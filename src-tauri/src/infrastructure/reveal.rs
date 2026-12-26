//! Muestra un archivo o carpeta del repositorio en el explorador del sistema.

use std::path::{Path, PathBuf};
use std::process::Command;

use crate::domain::Res;

/// Abre `root`, o su carpeta con `file` seleccionado. Si `file` ya no existe (borrado o de otro
/// commit), abre la carpeta más cercana que sí exista.
pub fn reveal(root: &str, file: Option<&str>) -> Res<()> {
    let (target, select) = resolve(root, file)?;
    let mut cmd = command(&target, select);
    cmd.spawn()
        .map_err(|e| format!("No se pudo abrir el explorador: {e}"))?;
    Ok(())
}

const RELEASES: &str = "https://github.com/Guillelin/KronoGit/releases/tag/";

/// Abre en el navegador la página de una versión de KronoGit. Solo admite etiquetas como `v1.2.3`.
pub fn open_release(tag: &str) -> Res<()> {
    if tag.is_empty() || !tag.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err("Versión no válida.".into());
    }
    let url = format!("{RELEASES}{tag}");
    command(Path::new(&url), false)
        .spawn()
        .map_err(|e| format!("No se pudo abrir el navegador: {e}"))?;
    Ok(())
}

/// Ruta a abrir y si hay que seleccionarla. Nunca sale de `root`.
fn resolve(root: &str, file: Option<&str>) -> Res<(PathBuf, bool)> {
    let root = Path::new(root)
        .canonicalize()
        .map_err(|_| "La carpeta del repositorio ya no existe.")?;
    let mut target = root.join(file.unwrap_or_default());
    while !target.exists() {
        target = target.parent().ok_or("Ruta no válida.")?.to_path_buf();
    }
    let target = target.canonicalize().map_err(|e| e.to_string())?;
    if !target.starts_with(&root) {
        return Err("La ruta está fuera del repositorio.".into());
    }
    let select = target.is_file();
    Ok((target, select))
}

#[cfg(target_os = "macos")]
fn command(target: &Path, select: bool) -> Command {
    let mut cmd = Command::new("open");
    if select {
        cmd.arg("-R");
    }
    cmd.arg(target);
    cmd
}

#[cfg(windows)]
fn command(target: &Path, select: bool) -> Command {
    use std::os::windows::process::CommandExt;
    let mut cmd = Command::new("explorer");
    if select {
        // explorer exige «/select,ruta» como un solo argumento sin comillas extra.
        let mut arg = std::ffi::OsString::from("/select,");
        arg.push(target);
        cmd.raw_arg(arg);
    } else {
        cmd.arg(target);
    }
    cmd
}

// shortcut: xdg-open no puede seleccionar el archivo; abre su carpeta. Usar D-Bus FileManager1 si hace falta.
#[cfg(all(unix, not(target_os = "macos")))]
fn command(target: &Path, select: bool) -> Command {
    let mut cmd = Command::new("xdg-open");
    cmd.arg(if select {
        target.parent().unwrap_or(target)
    } else {
        target
    });
    cmd
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_inside_the_repo_only() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("repo");
        std::fs::create_dir_all(root.join("src")).unwrap();
        std::fs::write(root.join("src/a.txt"), "").unwrap();
        let r = root.to_str().unwrap();
        let real = root.canonicalize().unwrap();

        assert_eq!(resolve(r, None).unwrap(), (real.clone(), false));
        assert_eq!(resolve(r, Some("src/a.txt")).unwrap(), (real.join("src/a.txt"), true));
        // Borrado: abre la carpeta que sigue existiendo.
        assert_eq!(resolve(r, Some("src/gone/b.txt")).unwrap(), (real.join("src"), false));
        assert!(resolve(r, Some("../")).is_err());
        assert!(resolve(r, Some("/etc/passwd")).is_err());
    }
}
