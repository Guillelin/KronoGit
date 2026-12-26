//! Casos de uso sobre un repositorio.

use std::path::Path;

use super::ports::{GitClient, RepositoryReader};
use crate::domain::graph::layout;
use crate::domain::models::{CommitInfo, Graph, RepoStatus, Target};
use crate::domain::Res;

const NO_REMOTE: &str = "Este repositorio no tiene ningún remoto configurado.";

pub struct RepositoryService {
    pub reader: Box<dyn RepositoryReader>,
    pub git: Box<dyn GitClient>,
}

impl RepositoryService {
    pub fn graph(&self, path: &str, limit: usize) -> Res<Graph> {
        let (history, has_more) = self.reader.history(path, limit)?;
        let topology: Vec<_> = history
            .iter()
            .map(|c| (c.oid.clone(), c.parents.clone()))
            .collect();
        let commits = history
            .into_iter()
            .zip(layout(&topology))
            .map(|(c, row)| CommitInfo {
                oid: c.oid,
                summary: c.summary,
                author: c.author,
                time: c.time,
                refs: c.refs,
                row,
            })
            .collect();
        Ok(Graph { commits, has_more })
    }

    pub fn fetch(&self, path: &str) -> Res<()> {
        let remote = self.reader.status(path)?.remote.ok_or(NO_REMOTE)?;
        self.git.fetch(path, &remote)
    }

    /// Estado apto para integrar o subir: en una rama y sin operaciones a medias.
    fn ready(&self, path: &str) -> Res<RepoStatus> {
        let status = self.reader.status(path)?;
        if status.in_progress {
            return Err("Hay un merge o rebase a medias. Termínalo antes de sincronizar.".into());
        }
        if status.branch.is_none() {
            return Err("HEAD no está en ninguna rama. Cambia a una rama para sincronizar.".into());
        }
        Ok(status)
    }

    /// Integra lo ya descargado: fast-forward si se puede y, si no, rebase que se revierte ante conflictos.
    /// Devuelve un aviso si los cambios locales acabaron en el stash.
    fn integrate(&self, path: &str) -> Res<Option<String>> {
        let status = self.ready(path)?;
        if status.behind == 0 {
            return Ok(None);
        }
        let before = self.reader.stashes(path)?.len();
        if status.ahead == 0 {
            self.git.fast_forward(path)?;
        } else if let Err(e) = self.git.rebase(path) {
            // Si el rebase ni siquiera empezó no hay nada que abortar.
            if !self.reader.status(path)?.in_progress {
                return Err(e);
            }
            self.git.abort_rebase(path).map_err(|abort| {
                format!("El rebase tuvo conflictos y no se pudo revertir: {abort}")
            })?;
            return Err(format!(
                "Tus commits chocan con los del remoto. Se revirtió el rebase y tu rama quedó como estaba.\n\n{e}"
            ));
        }
        Ok((self.reader.stashes(path)?.len() > before).then(|| {
            "Tus cambios sin guardar chocan con lo descargado. Siguen a salvo en el stash.".into()
        }))
    }

    pub fn pull(&self, path: &str) -> Res<Option<String>> {
        self.ready(path)?;
        self.fetch(path)?;
        self.integrate(path)
    }

    /// Sube la rama; si no tiene upstream, la publica.
    pub fn push(&self, path: &str) -> Res<()> {
        let status = self.ready(path)?;
        if status.upstream.is_some() {
            return self.git.push(path);
        }
        self.git.publish(path, &status.remote.ok_or(NO_REMOTE)?)
    }

    /// Crea una etiqueta anotada en HEAD y, con `push`, la sube al remoto de la rama.
    pub fn create_tag(&self, path: &str, name: &str, message: &str, push: bool) -> Res<()> {
        let name = name.trim();
        // Sin «-» inicial, para que nunca se lea como opción de git.
        if name.is_empty() || name.starts_with('-') || !self.git.valid_tag(path, name) {
            return Err("Ese nombre no vale para una etiqueta. Usa algo como v1.2.0.".into());
        }
        let status = self.reader.status(path)?;
        if status.head.is_none() {
            return Err("Haz al menos un commit antes de crear una etiqueta.".into());
        }
        let remote = if push { Some(status.remote.ok_or(NO_REMOTE)?) } else { None };
        let message = if message.trim().is_empty() { name } else { message.trim() };
        self.git.create_tag(path, name, message)?;
        if let Some(remote) = remote {
            // Si no sube, se borra: así se puede reintentar con el mismo nombre.
            if let Err(e) = self.git.push_tag(path, &remote, name) {
                let _ = self.git.delete_tag(path, name);
                return Err(format!("No se pudo subir la etiqueta, así que no se ha creado.\n\n{e}"));
            }
        }
        Ok(())
    }

    pub fn sync(&self, path: &str) -> Res<Option<String>> {
        let warning = self.pull(path)?;
        let status = self.reader.status(path)?;
        if status.ahead > 0 || status.upstream.is_none() {
            self.push(path).map_err(|e| match &warning {
                Some(w) => format!("{w}\n\n{e}"),
                None => e,
            })?;
        }
        Ok(warning)
    }

    /// Clona en `parent/<nombre del repo>` y devuelve la ruta creada.
    pub fn clone_repo(&self, url: &str, parent: &str) -> Res<String> {
        let url = url.trim();
        let name = url
            .trim_end_matches('/')
            .rsplit(['/', ':', '\\'])
            .next()
            .unwrap_or_default()
            .trim_end_matches(".git");
        if matches!(name, "" | "." | "..") {
            return Err("La URL no parece la de un repositorio Git.".into());
        }
        self.git.clone_repo(url, parent, name)?;
        Ok(Path::new(parent).join(name).to_string_lossy().into())
    }

    // `status` da rutas relativas a la raíz, así que hay que ejecutar desde ella.
    pub fn stage(&self, path: &str, files: &[String]) -> Res<()> {
        self.git.stage(&self.reader.root(path)?, files)
    }

    pub fn unstage(&self, path: &str, files: &[String]) -> Res<()> {
        self.git.unstage(&self.reader.root(path)?, files)
    }

    pub fn stash_files(&self, path: &str, files: &[String]) -> Res<()> {
        let names: Vec<&str> = files.iter().map(|f| f.rsplit('/').next().unwrap_or(f)).collect();
        let message = match names.as_slice() {
            [one] => one.to_string(),
            [a, b] => format!("{a} y {b}"),
            [a, rest @ ..] => format!("{a} y {} más", rest.len()),
            [] => return Ok(()),
        };
        self.git.stash_files(&self.reader.root(path)?, files, &message)
    }

    /// Añade `files` al .gitignore de la raíz: cada ruta exacta o, con `by_name`, su nombre en cualquier carpeta.
    pub fn ignore(&self, path: &str, files: &[String], by_name: bool) -> Res<()> {
        let root = self.reader.root(path)?;
        let gitignore = Path::new(&root).join(".gitignore");
        let current = std::fs::read_to_string(&gitignore).unwrap_or_default();
        let mut text = current.clone();
        if !text.is_empty() && !text.ends_with('\n') {
            text.push('\n');
        }
        for file in files {
            let line = ignore_pattern(file, by_name)?;
            if !current.lines().any(|l| l == line) && !text.lines().any(|l| l == line) {
                text.push_str(&line);
                text.push('\n');
            }
        }
        std::fs::write(&gitignore, text).map_err(|e| format!("No se pudo escribir el .gitignore: {e}"))
    }

    pub fn commit(&self, path: &str, message: &str) -> Res<()> {
        if message.trim().is_empty() {
            return Err("Escribe un mensaje para el commit.".into());
        }
        self.git.commit(path, message)
    }

    /// Cambia de rama. Con `auto_stash`, guarda los cambios y los recupera en la rama nueva.
    /// Devuelve un aviso si no se pudieron recuperar.
    pub fn switch_branch(
        &self,
        path: &str,
        name: &str,
        remote: bool,
        auto_stash: bool,
    ) -> Res<Option<String>> {
        let (mut target, mut track) = (name.to_string(), false);
        if remote {
            let (local, exists) = self.reader.local_branch(path, name)?;
            if exists {
                target = local;
            } else {
                track = true;
            }
        }

        let before = self.reader.stashes(path)?.len();
        if auto_stash && !self.reader.status(path)?.files.is_empty() {
            let message = format!("KronoGit: auto-stash al cambiar a {target}");
            self.git.stash_push(path, &message)?;
        }
        let stashed = self.reader.stashes(path)?.len() > before;

        let switched = self.git.switch(path, &target, track);
        let restored = if stashed {
            self.git.stash_pop(path, 0, true)
        } else {
            Ok(())
        };
        match (switched, restored) {
            (Ok(_), Ok(_)) => Ok(None),
            (Ok(_), Err(e)) => Ok(Some(format!(
                "Rama cambiada, pero tus cambios chocan con ella. Siguen a salvo en el stash.\n\n{e}"
            ))),
            (Err(e), Ok(_)) => Err(e),
            (Err(e), Err(_)) => Err(format!("{e}\n\nTus cambios siguen a salvo en el stash.")),
        }
    }

    /// Lo que hay en `path`, sin crear ni modificar nada.
    pub fn target(&self, path: &str) -> Res<Target> {
        let path = Path::new(path);
        let folder = path.is_dir();
        let dir = if folder { Some(path) } else { path.parent() };
        let dir = dir.ok_or("Ruta no válida.")?.to_string_lossy().into_owned();
        let name = path
            .file_name()
            .map_or_else(|| dir.clone(), |n| n.to_string_lossy().into());
        let mut target = Target {
            root: None,
            scope: String::new(),
            name,
            folder,
            needs_author: !self.git.has_author(&dir),
            files: vec![],
        };
        let Ok(root) = self.reader.root(&dir) else {
            return Ok(target);
        };
        target.scope = self.git.prefix(&dir)?;
        if !folder {
            target.scope.push_str(&target.name);
        }
        target.files = self.reader.status(&root)?.files;
        target.files.retain(|f| {
            if folder {
                f.path.starts_with(&target.scope)
            } else {
                f.path == target.scope
            }
        });
        // Un archivo preparado a medias llega dos veces seguidas; aquí es un solo cambio.
        target.files.dedup_by(|a, b| a.path == b.path);
        target.root = Some(root);
        Ok(target)
    }

    /// Guarda una versión; la primera vez prepara la carpeta.
    pub fn save_version(&self, path: &str, note: &str, author: &str) -> Res<()> {
        if note.trim().is_empty() {
            return Err("Escribe una nota para reconocer esta versión.".into());
        }
        let mut target = self.target(path)?;
        let dir = match (&target.root, target.folder) {
            (Some(root), _) => root.clone(),
            (None, true) => path.to_string(),
            (None, false) => Path::new(path)
                .parent()
                .ok_or("Ruta no válida.")?
                .to_string_lossy()
                .into(),
        };
        if target.needs_author && author.trim().is_empty() {
            return Err("Escribe tu nombre.".into());
        }
        if target.root.is_none() {
            check_can_init(Path::new(&dir))?;
            self.git.init(&dir)?;
            target = self.target(path)?;
        }
        let root = target.root.ok_or("No se pudo preparar la carpeta.")?;
        if self.reader.status(&root)?.in_progress {
            return Err("Este proyecto tiene una combinación a medias. Ábrelo en KronoGit para terminarla.".into());
        }
        if target.files.is_empty() {
            return Err("No hay cambios desde la última versión.".into());
        }
        if target.needs_author {
            self.git.set_author(&root, author.trim())?;
        }
        self.git.save(&root, &target.scope, note)
    }

    /// Copia junto al original la versión `oid` de `file`, sin tocar el actual. Devuelve la ruta creada.
    pub fn restore_copy(&self, root: &str, oid: &str, file: &str) -> Res<String> {
        let original = Path::new(root).join(file);
        let folder = original.parent().ok_or("Ruta no válida.")?;
        std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
        let stem = original.file_stem().ok_or("Ruta no válida.")?.to_string_lossy();
        let ext = original
            .extension()
            .map_or_else(String::new, |e| format!(".{}", e.to_string_lossy()));
        let version = oid.get(..7).unwrap_or(oid);
        let dest = (1..100)
            .map(|n| {
                let extra = if n == 1 { String::new() } else { format!(" {n}") };
                folder.join(format!("{stem} (versión {version}){extra}{ext}"))
            })
            .find(|p| !p.exists())
            .ok_or("Ya hay demasiadas copias de esta versión.")?;
        self.git.export(root, oid, file, &dest)?;
        Ok(dest.to_string_lossy().into())
    }

    /// Recupera un stash por su OID: el índice podría haber cambiado desde que se listó.
    pub fn stash_pop(&self, path: &str, oid: &str) -> Res<()> {
        let index = self
            .reader
            .stashes(path)?
            .iter()
            .position(|s| s.oid == oid)
            .ok_or("Ese stash ya no existe.")?;
        self.git
            .stash_pop(path, index, false)
            .map_err(|e| format!("No se pudo aplicar limpiamente; el stash se conserva.\n\n{e}"))
    }
}

/// Evita convertir por error la carpeta personal, o una unidad entera, en un proyecto.
fn check_can_init(folder: &Path) -> Res<()> {
    let real = |p: &Path| p.canonicalize().unwrap_or_else(|_| p.to_path_buf());
    let folder = real(folder);
    let is_home = ["HOME", "USERPROFILE"]
        .iter()
        .filter_map(std::env::var_os)
        .any(|home| real(Path::new(&home)).starts_with(&folder));
    if is_home || folder.parent().is_none() {
        return Err("Esa carpeta es demasiado grande para versionarla entera. Elige una carpeta de un proyecto.".into());
    }
    Ok(())
}

/// Línea de .gitignore que coincide solo con `file`, con los comodines escapados.
fn ignore_pattern(file: &str, by_name: bool) -> Res<String> {
    let target = if by_name { file.rsplit('/').next().unwrap_or(file) } else { file };
    if target.is_empty() || target.contains('\n') || target.split('/').any(|p| p == "..") {
        return Err("Ruta no válida.".into());
    }
    let mut line: String = target
        .chars()
        .flat_map(|c| match c {
            '*' | '?' | '[' | '\\' => vec!['\\', c],
            c => vec![c],
        })
        .collect();
    if line.starts_with('#') || line.starts_with('!') {
        line.insert(0, '\\');
    }
    if line.ends_with(' ') {
        line = format!("{}\\ ", &line[..line.len() - 1]);
    }
    Ok(if by_name { line } else { format!("/{line}") })
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignore_patterns_match_only_that_file() {
        let p = |f: &str, by_name: bool| ignore_pattern(f, by_name).unwrap();
        assert_eq!(p("src/.DS_Store", false), "/src/.DS_Store");
        assert_eq!(p("src/.DS_Store", true), ".DS_Store");
        assert_eq!(p("a/b *[1]?.txt", false), "/a/b \\*\\[1]\\?.txt");
        assert_eq!(p("#nota", true), "\\#nota");
        assert_eq!(p("x ", true), "x\\ ");
        assert!(ignore_pattern("../fuera", false).is_err());
        assert!(ignore_pattern("a\nb", false).is_err());
    }
}
