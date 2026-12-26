//! Lo que la aplicación necesita del exterior.

use std::future::Future;
use std::pin::Pin;

use crate::domain::models::*;
use crate::domain::Res;

/// Lectura de un repositorio local.
pub trait RepositoryReader: Send + Sync {
    /// Raíz del repositorio que contiene `path`.
    fn root(&self, path: &str) -> Res<String>;
    fn status(&self, path: &str) -> Res<RepoStatus>;
    fn refs(&self, path: &str) -> Res<Refs>;
    fn stashes(&self, path: &str) -> Res<Vec<Named>>;
    /// Hasta `limit` commits, hijos antes que padres, y si quedan más.
    fn history(&self, path: &str, limit: usize) -> Res<(Vec<Commit>, bool)>;
    fn commit_detail(&self, path: &str, oid: &str) -> Res<CommitDetail>;
    fn file_diff(&self, path: &str, target: &DiffTarget) -> Res<FileDiff>;
    /// Nombre local de `origin/x` y si esa rama local ya existe.
    fn local_branch(&self, path: &str, remote_branch: &str) -> Res<(String, bool)>;
}

/// Operaciones que ejecuta Git: red, escritura y consultas que libgit2 no resuelve bien.
pub trait GitClient: Send + Sync {
    fn fetch(&self, path: &str, remote: &str) -> Res<()>;
    fn fast_forward(&self, path: &str) -> Res<()>;
    fn rebase(&self, path: &str) -> Res<()>;
    fn abort_rebase(&self, path: &str) -> Res<()>;
    fn push(&self, path: &str) -> Res<()>;
    /// Primer push de una rama: la crea en `remote` y la deja como upstream.
    fn publish(&self, path: &str, remote: &str) -> Res<()>;
    fn clone_repo(&self, url: &str, parent: &str, name: &str) -> Res<()>;
    /// `files` son rutas relativas a `root`.
    fn stage(&self, root: &str, files: &[String]) -> Res<()>;
    fn unstage(&self, root: &str, files: &[String]) -> Res<()>;
    fn commit(&self, path: &str, message: &str) -> Res<()>;
    /// Con `track`, crea la rama local que sigue a la remota `name`.
    fn switch(&self, path: &str, name: &str, track: bool) -> Res<()>;
    fn stash_push(&self, path: &str, message: &str) -> Res<()>;
    /// Guarda en un stash solo `files` (relativos a `root`), nuevos incluidos.
    fn stash_files(&self, root: &str, files: &[String], message: &str) -> Res<()>;
    fn stash_pop(&self, path: &str, index: usize, restore_index: bool) -> Res<()>;
    /// Etiqueta anotada en HEAD. `name` debe venir validado.
    fn create_tag(&self, path: &str, name: &str, message: &str) -> Res<()>;
    fn delete_tag(&self, path: &str, name: &str) -> Res<()>;
    fn push_tag(&self, path: &str, remote: &str, name: &str) -> Res<()>;
    /// `git check-ref-format`: si `name` vale como nombre de etiqueta.
    fn valid_tag(&self, path: &str, name: &str) -> bool;
    fn blame(&self, path: &str, file: &str, oid: Option<&str>) -> Res<Blame>;
    fn file_history(&self, path: &str, file: &str, oid: Option<&str>) -> Res<Vec<FileCommit>>;
    fn init(&self, folder: &str) -> Res<()>;
    /// Ruta de `folder` desde la raíz del repositorio: vacía o terminada en `/`.
    fn prefix(&self, folder: &str) -> Res<String>;
    fn has_author(&self, folder: &str) -> bool;
    fn set_author(&self, folder: &str, name: &str) -> Res<()>;
    /// Confirma todo lo que haya bajo `scope` (relativo a `root`), y nada más.
    fn save(&self, root: &str, scope: &str, message: &str) -> Res<()>;
    /// Escribe en `dest`, que no debe existir, el contenido de `file` en el commit `oid`.
    fn export(&self, root: &str, oid: &str, file: &str, dest: &std::path::Path) -> Res<()>;
}

/// Credenciales guardadas en el sistema.
pub trait CredentialStore: Send + Sync {
    /// Nunca abre ventanas. `path` permite respetar la configuración de un repositorio.
    fn find(&self, path: Option<&str>, url: &str) -> Option<Credential>;
    /// Abre el inicio de sesión y guarda el resultado.
    fn login(&self, url: &str) -> Res<()>;
    fn logout(&self, url: &str) -> Res<()>;
    fn github_accounts(&self) -> Res<Vec<String>>;
    fn github_login(&self) -> Res<()>;
    fn github_logout(&self, name: &str) -> Res<()>;
    fn azure_orgs(&self) -> Vec<String>;
}

pub type Pending<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// API REST del host remoto.
pub trait HostApi: Send + Sync {
    fn get(&self, path: String, url: String, accept: String) -> Pending<'_, Res<String>>;
    /// Olvida las credenciales en memoria tras un cambio de sesión.
    fn forget_credentials(&self);
}
