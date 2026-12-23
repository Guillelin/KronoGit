//! Reglas y modelos de KronoGit. No conoce git2, Tauri ni la red.

pub mod graph;
pub mod models;

/// El error es un texto listo para mostrar al usuario.
pub type Res<T> = Result<T, String>;
