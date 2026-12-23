//! Datos que viajan entre capas y, serializados, hasta la interfaz.

use std::collections::HashMap;

use serde::Serialize;

use super::graph::Row;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChange {
    pub path: String,
    pub old_path: Option<String>,
    pub status: &'static str,
    pub staged: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoStatus {
    pub path: String,
    pub name: String,
    /// `None` con HEAD desacoplado.
    pub branch: Option<String>,
    pub head: Option<String>,
    pub upstream: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    /// Hay un merge, rebase, cherry-pick... a medias.
    pub in_progress: bool,
    /// Remoto de la rama; si no tiene, `origin` o el primero que exista.
    #[serde(skip)]
    pub remote: Option<String>,
    pub remote_url: Option<String>,
    pub files: Vec<FileChange>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Named {
    pub name: String,
    pub oid: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Refs {
    pub local: Vec<Named>,
    pub remote: Vec<Named>,
    pub tags: Vec<Named>,
    /// Del más reciente al más antiguo; `name` es el mensaje.
    pub stashes: Vec<Named>,
}

#[derive(Serialize)]
pub struct RefLabel {
    pub name: String,
    pub kind: &'static str,
}

/// Un commit tal como sale del historial, sin posición en el grafo.
pub struct Commit {
    pub oid: String,
    pub parents: Vec<String>,
    pub summary: String,
    pub author: String,
    /// Segundos Unix.
    pub time: i64,
    pub refs: Vec<RefLabel>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitInfo {
    pub oid: String,
    pub summary: String,
    pub author: String,
    /// Segundos Unix.
    pub time: i64,
    pub refs: Vec<RefLabel>,
    #[serde(flatten)]
    pub row: Row,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Graph {
    pub commits: Vec<CommitInfo>,
    pub has_more: bool,
}

#[derive(Serialize)]
pub struct CommitDetail {
    pub message: String,
    pub author: String,
    pub email: String,
    pub files: Vec<FileChange>,
}

#[derive(Serialize)]
pub struct DiffLine {
    /// `+`, `-` o espacio.
    pub kind: char,
    pub old: Option<u32>,
    pub new: Option<u32>,
    pub text: String,
}

#[derive(Serialize)]
pub struct Hunk {
    pub header: String,
    pub lines: Vec<DiffLine>,
}

#[derive(Serialize, Default)]
pub struct FileDiff {
    pub binary: bool,
    pub truncated: bool,
    pub hunks: Vec<Hunk>,
}

/// Qué diff mostrar: el del commit `oid` o, sin él, el del índice (`staged`) o el directorio de trabajo.
pub struct DiffTarget {
    pub file: String,
    pub old_file: Option<String>,
    pub staged: bool,
    pub oid: Option<String>,
}

#[derive(Serialize, Default)]
pub struct BlameCommit {
    pub author: String,
    pub time: i64,
    pub summary: String,
    /// Ruta que tenía el archivo en ese commit.
    pub path: String,
}

#[derive(Serialize)]
pub struct BlameLine {
    pub oid: String,
    pub text: String,
}

/// Autoría línea por línea. Las líneas sin confirmar llevan un OID de ceros.
#[derive(Serialize, Default)]
pub struct Blame {
    pub commits: HashMap<String, BlameCommit>,
    pub lines: Vec<BlameLine>,
    pub truncated: bool,
}

/// Un commit que tocó un archivo, con el cambio que le hizo.
#[derive(Serialize)]
pub struct FileCommit {
    pub oid: String,
    pub author: String,
    pub time: i64,
    pub summary: String,
    pub file: FileChange,
}

/// La carpeta o archivo sobre el que se abrió la ventana sencilla.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    /// `None` si todavía no se ha guardado ninguna versión ahí.
    pub root: Option<String>,
    /// Ruta desde la raíz; vacía si es la propia raíz.
    pub scope: String,
    pub name: String,
    pub folder: bool,
    pub needs_author: bool,
    pub files: Vec<FileChange>,
}

pub struct Credential {
    pub user: String,
    pub secret: String,
}
