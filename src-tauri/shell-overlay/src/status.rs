//! Estado de cada ruta de un repositorio. Git se consulta en segundo plano: el Explorador nunca espera.

use std::collections::{HashMap, HashSet};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

/// Al expirar, la siguiente consulta vuelve a preguntar a Git.
const TTL: Duration = Duration::from_secs(4);

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum State {
    Clean,
    Modified,
    Added,
    Conflicted,
}

/// Ruta relativa (minúsculas, con `/`) de archivos y carpetas. La raíz es "".
pub type States = HashMap<String, State>;

/// Combina la lista de archivos versionados (`ls-files -z`) con `status --porcelain -z`.
/// Cada carpeta toma el estado más llamativo de su contenido.
pub fn parse(tracked: &str, porcelain: &str) -> States {
    let mut states = States::new();
    let rank = |s: State| match s {
        State::Clean => 0,
        State::Added => 1,
        State::Modified => 2,
        State::Conflicted => 3,
    };
    let mut set = |path: &str, state: State| {
        let path = path.trim_end_matches('/').to_lowercase();
        states.insert(path.clone(), state);
        // Para la carpeta, un archivo nuevo o borrado también es «hay cambios».
        let inherited = if state == State::Added { State::Modified } else { state };
        let mut rest = path.as_str();
        while !rest.is_empty() {
            rest = rest.rfind('/').map_or("", |i| &rest[..i]);
            let parent = states.entry(rest.to_string()).or_insert(inherited);
            if rank(inherited) > rank(*parent) {
                *parent = inherited;
            }
        }
    };
    for file in tracked.split('\0').filter(|f| !f.is_empty()) {
        set(file, State::Clean);
    }
    let mut records = porcelain.split('\0');
    while let Some(record) = records.next() {
        let (Some(code), Some(path)) = (record.get(..2), record.get(3..)) else {
            continue;
        };
        // Un renombrado trae además la ruta antigua.
        if code.contains(['R', 'C']) {
            records.next();
        }
        let state = match code {
            "DD" | "AU" | "UD" | "UA" | "DU" | "AA" | "UU" => State::Conflicted,
            "??" => State::Added,
            c if c.starts_with('A') => State::Added,
            _ => State::Modified,
        };
        set(path, state);
    }
    states
}

fn git(root: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git")
        .current_dir(root)
        // Sin bloqueos opcionales: no debe estorbar al git del usuario.
        .arg("--no-optional-locks")
        .args(args)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .output()
        .ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

pub fn read(root: &Path) -> Option<States> {
    let tracked = git(root, &["ls-files", "-z"])?;
    let changes = git(root, &["status", "--porcelain", "-z", "--untracked-files=all"])?;
    Some(parse(&tracked, &changes))
}

#[derive(Default)]
struct Repo {
    states: States,
    read_at: Option<Instant>,
    reading: bool,
    /// Carpetas que el Explorador ha consultado, para repintarlas si algo cambia.
    shown: HashSet<PathBuf>,
}

static REPOS: LazyLock<Mutex<HashMap<PathBuf, Repo>>> = LazyLock::new(Mutex::default);

/// Estado conocido de `path`. Devuelve `None` fuera de un repositorio o mientras no se haya leído.
pub fn lookup(path: &Path, changed: fn(&Path)) -> Option<State> {
    let root = path.ancestors().find(|p| p.join(".git").exists())?.to_path_buf();
    let relative = path.strip_prefix(&root).ok()?.to_string_lossy().replace('\\', "/").to_lowercase();
    if relative == ".git" || relative.starts_with(".git/") {
        return None;
    }
    let mut repos = REPOS.lock().ok()?;
    let repo = repos.entry(root.clone()).or_default();
    if let Some(folder) = path.parent() {
        repo.shown.insert(folder.to_path_buf());
    }
    if !repo.reading && repo.read_at.is_none_or(|t| t.elapsed() > TTL) {
        repo.reading = true;
        std::thread::spawn(move || {
            let states = read(&root);
            let Ok(mut repos) = REPOS.lock() else { return };
            let Some(repo) = repos.get_mut(&root) else { return };
            repo.reading = false;
            repo.read_at = Some(Instant::now());
            let Some(states) = states else { return };
            if states == repo.states {
                return;
            }
            repo.states = states;
            let shown: Vec<_> = repo.shown.iter().cloned().collect();
            drop(repos);
            shown.iter().for_each(|folder| changed(folder));
        });
    }
    repo.states.get(&relative).copied()
}
