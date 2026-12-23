//! Casos de uso sobre un repositorio.

use std::path::Path;

use super::ports::{GitClient, RepositoryReader};
use crate::domain::graph::layout;
use crate::domain::models::{CommitInfo, Graph, RepoStatus};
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
