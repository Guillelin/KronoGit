//! Operaciones con el CLI de `git`: red y escritura.
//!
//! La escritura local también pasa por aquí porque libgit2 ignora hooks, firma GPG/SSH y
//! filtros externos (Git LFS); la red, porque el CLI hereda las llaves SSH y el Credential Manager.

use std::io::Write;
use std::process::{Command, Stdio};

use crate::application::ports::GitClient;
use crate::domain::models::{Blame, BlameLine, FileChange, FileCommit};
use crate::domain::Res;

const MAX_BLAME_LINES: usize = 5000;
const MAX_FILE_COMMITS: &str = "-300";

pub struct GitCli;

pub fn git_command(cwd: &str) -> Command {
    let mut cmd = Command::new("git");
    cmd.current_dir(cwd)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_EDITOR", "true");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    #[cfg(target_os = "macos")]
    {
        // Las apps abiertas desde Finder no heredan el PATH del shell (Homebrew, GCM).
        let path = std::env::var("PATH").unwrap_or_default();
        cmd.env("PATH", format!("{path}:/opt/homebrew/bin:/usr/local/bin"));
    }
    cmd
}

pub fn run(cmd: Command, input: &str) -> Res<String> {
    Ok(run_raw(cmd, input)?.trim().to_string())
}

/// Ejecuta el comando con `input` por stdin y devuelve stdout intacto, o toda la salida como error.
fn run_raw(mut cmd: Command, input: &str) -> Res<String> {
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("No se pudo ejecutar git (¿está instalado y en el PATH?): {e}"))?;
    // Si git termina sin leer stdin, el error útil es el suyo, no el de la tubería.
    let _ = child.stdin.take().unwrap().write_all(input.as_bytes());
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    if out.status.success() {
        return Ok(stdout);
    }
    // Los conflictos se anuncian por stdout y el resto de errores por stderr.
    let stderr = String::from_utf8_lossy(&out.stderr);
    let message = format!("{}\n{}", stderr.trim(), stdout.trim());
    Err(match message.trim() {
        "" => format!("git terminó con {}", out.status),
        m => m.to_string(),
    })
}

pub fn git(path: &str, args: &[&str]) -> Res<String> {
    let mut cmd = git_command(path);
    cmd.args(args);
    run(cmd, "")
}

/// Como `git`, pero para comandos de red.
fn git_net(path: &str, args: &[&str]) -> Res<()> {
    let mut cmd = git_command(path);
    // shortcut: sin terminal, ssh se colgaría pidiendo passphrase o confirmar el host, así que falla
    // con un error claro; integrar un SSH_ASKPASS propio si hacen falta llaves sin ssh-agent.
    let custom_ssh = ["GIT_SSH_COMMAND", "GIT_SSH"]
        .iter()
        .any(|v| std::env::var_os(v).is_some())
        || git2::Repository::open(path)
            .and_then(|r| r.config())
            .or_else(|_| git2::Config::open_default())
            .is_ok_and(|c| c.get_string("core.sshCommand").is_ok());
    if !custom_ssh {
        cmd.env("GIT_SSH_COMMAND", "ssh -o BatchMode=yes");
    }
    cmd.args(args);
    run(cmd, "").map(drop)
}

fn with_paths(root: &str, args: &[&str], files: &[String]) -> Res<()> {
    if files.is_empty() {
        return Ok(());
    }
    let mut cmd = git_command(root);
    // Solo aquí: `git stash -u` usa por dentro pathspecs mágicos que esto rompería.
    cmd.env("GIT_LITERAL_PATHSPECS", "1")
        .args(args)
        .args(["--pathspec-from-file=-", "--pathspec-file-nul"]);
    run(cmd, &files.join("\0")).map(drop)
}

/// Revisión opcional para `blame` y `log`. Solo acepta un OID, para que nunca se lea como opción.
fn revision(oid: Option<&str>) -> Res<Option<&str>> {
    match oid {
        Some(o) if o.is_empty() || !o.bytes().all(|b| b.is_ascii_hexdigit()) => {
            Err("El identificador del commit no es válido.".into())
        }
        o => Ok(o),
    }
}

impl GitClient for GitCli {
    fn fetch(&self, path: &str, remote: &str) -> Res<()> {
        git_net(path, &["fetch", "--", remote])
    }

    fn fast_forward(&self, path: &str) -> Res<()> {
        git(path, &["merge", "--ff-only", "--autostash", "@{u}"]).map(drop)
    }

    fn rebase(&self, path: &str) -> Res<()> {
        git(path, &["rebase", "--autostash", "--rebase-merges", "@{u}"]).map(drop)
    }

    fn abort_rebase(&self, path: &str) -> Res<()> {
        git(path, &["rebase", "--abort"]).map(drop)
    }

    fn push(&self, path: &str) -> Res<()> {
        // Sin refspec: respeta push.default, que evita subir a una rama con otro nombre.
        git_net(path, &["push"])
    }

    fn publish(&self, path: &str, remote: &str) -> Res<()> {
        git_net(path, &["push", "-u", "--", remote, "HEAD"])
    }

    fn clone_repo(&self, url: &str, parent: &str, name: &str) -> Res<()> {
        git_net(parent, &["clone", "--", url, name])
    }

    fn stage(&self, root: &str, files: &[String]) -> Res<()> {
        with_paths(root, &["add"], files)
    }

    fn unstage(&self, root: &str, files: &[String]) -> Res<()> {
        with_paths(root, &["reset", "-q"], files)
    }

    fn commit(&self, path: &str, message: &str) -> Res<()> {
        let mut cmd = git_command(path);
        cmd.args(["commit", "-F", "-"]);
        run(cmd, message).map(drop)
    }

    fn switch(&self, path: &str, name: &str, track: bool) -> Res<()> {
        let args: &[&str] = if track {
            &["switch", "--track", name]
        } else {
            &["switch", name]
        };
        git(path, args).map(drop)
    }

    fn stash_push(&self, path: &str, message: &str) -> Res<()> {
        git(path, &["stash", "push", "-u", "-m", message]).map(drop)
    }

    fn stash_files(&self, root: &str, files: &[String], message: &str) -> Res<()> {
        if files.is_empty() {
            return Ok(());
        }
        let mut cmd = git_command(root);
        // `:(literal)` en cada ruta en vez de GIT_LITERAL_PATHSPECS, que rompe `stash -u`.
        cmd.args(["stash", "push", "-u", "-m", message])
            .args(["--pathspec-from-file=-", "--pathspec-file-nul"]);
        let specs: Vec<String> = files.iter().map(|f| format!(":(literal){f}")).collect();
        run(cmd, &specs.join("\0")).map(drop)
    }

    fn create_tag(&self, path: &str, name: &str, message: &str) -> Res<()> {
        git(path, &["tag", "-a", "-m", message, name]).map(drop)
    }

    fn delete_tag(&self, path: &str, name: &str) -> Res<()> {
        git(path, &["tag", "-d", name]).map(drop)
    }

    fn push_tag(&self, path: &str, remote: &str, name: &str) -> Res<()> {
        git_net(path, &["push", "--", remote, &format!("refs/tags/{name}")])
    }

    fn valid_tag(&self, path: &str, name: &str) -> bool {
        git(path, &["check-ref-format", &format!("refs/tags/{name}")]).is_ok()
    }

    fn stash_pop(&self, path: &str, index: usize, restore_index: bool) -> Res<()> {
        let stash = format!("stash@{{{index}}}");
        let mut args = vec!["stash", "pop"];
        if restore_index {
            args.push("--index");
        }
        args.push(&stash);
        git(path, &args).map(drop)
    }

    // El blame de libgit2 no ve los cambios sin confirmar y es muy lento en historiales largos.
    fn blame(&self, path: &str, file: &str, oid: Option<&str>) -> Res<Blame> {
        let mut cmd = git_command(path);
        cmd.args(["-c", "core.quotePath=false", "blame", "--porcelain"])
            .args(revision(oid)?)
            .args(["--", file]);
        let out = run_raw(cmd, "")?;
        if out.contains('\0') {
            return Err("Archivo binario: no tiene autoría por línea.".into());
        }
        Ok(parse_blame(&out))
    }

    fn file_history(&self, path: &str, file: &str, oid: Option<&str>) -> Res<Vec<FileCommit>> {
        let mut cmd = git_command(path);
        cmd.env("GIT_LITERAL_PATHSPECS", "1")
            .args(["-c", "core.quotePath=false", "log", "--follow"])
            .args(["--name-status", "--format=%x1e%H%x1f%an%x1f%at%x1f%s"])
            .arg(MAX_FILE_COMMITS)
            .args(revision(oid)?)
            .args(["--", file]);
        Ok(parse_history(&run_raw(cmd, "")?))
    }

    fn init(&self, folder: &str) -> Res<()> {
        git(folder, &["init", "-q"])?;
        // Temporales de Office y del sistema: no son documentos del usuario.
        let exclude = std::path::Path::new(folder).join(".git/info/exclude");
        std::fs::create_dir_all(exclude.parent().unwrap())
            .and_then(|_| std::fs::write(exclude, "~$*\n.DS_Store\nThumbs.db\ndesktop.ini\n"))
            .map_err(|e| e.to_string())
    }

    fn prefix(&self, folder: &str) -> Res<String> {
        git(folder, &["rev-parse", "--show-prefix"])
    }

    fn has_author(&self, folder: &str) -> bool {
        git(folder, &["config", "user.name"]).is_ok() && git(folder, &["config", "user.email"]).is_ok()
    }

    fn set_author(&self, folder: &str, name: &str) -> Res<()> {
        git(folder, &["config", "user.name", name])?;
        git(folder, &["config", "user.email", "usuario@kronogit.local"]).map(drop)
    }

    fn save(&self, root: &str, scope: &str, message: &str) -> Res<()> {
        let scope = if scope.is_empty() { "." } else { scope };
        let literal = |args: &[&str]| {
            let mut cmd = git_command(root);
            cmd.env("GIT_LITERAL_PATHSPECS", "1").args(args).args(["--", scope]);
            cmd
        };
        run(literal(&["add", "-A"]), "")?;
        run(literal(&["commit", "-F", "-"]), message).map(drop)
    }

    fn export(&self, root: &str, oid: &str, file: &str, dest: &std::path::Path) -> Res<()> {
        let oid = revision(Some(oid))?.unwrap_or_default();
        let out = std::fs::File::create_new(dest).map_err(|e| format!("No se pudo crear la copia: {e}"))?;
        // Directo al archivo: un documento de Office es binario. `--filters` respeta Git LFS.
        let result = git_command(root)
            .args(["cat-file", "--filters", &format!("{oid}:{file}")])
            .stdout(out)
            .stderr(Stdio::piped())
            .output()
            .map_err(|e| e.to_string())?;
        if result.status.success() {
            return Ok(());
        }
        let _ = std::fs::remove_file(dest);
        Err(String::from_utf8_lossy(&result.stderr).trim().to_string())
    }
}

fn parse_blame(out: &str) -> Blame {
    let mut blame = Blame::default();
    let mut oid = String::new();
    for line in out.split('\n') {
        if let Some(text) = line.strip_prefix('\t') {
            if blame.lines.len() == MAX_BLAME_LINES {
                blame.truncated = true;
                break;
            }
            blame.lines.push(BlameLine {
                oid: oid.clone(),
                text: text.trim_end_matches('\r').into(),
            });
            continue;
        }
        let (key, value) = line.split_once(' ').unwrap_or((line, ""));
        if key.len() >= 40 && key.bytes().all(|b| b.is_ascii_hexdigit()) {
            oid = key.into();
            continue;
        }
        // Los datos de cada commit solo vienen la primera vez que aparece.
        let commit = match key {
            "author" | "author-time" | "summary" | "filename" => {
                blame.commits.entry(oid.clone()).or_default()
            }
            _ => continue,
        };
        match key {
            "author" => commit.author = value.into(),
            "author-time" => commit.time = value.parse().unwrap_or_default(),
            "summary" => commit.summary = value.into(),
            _ => commit.path = value.into(),
        }
    }
    blame
}

fn parse_history(out: &str) -> Vec<FileCommit> {
    out.split('\x1e')
        .filter_map(|record| {
            let (head, changes) = record.split_once('\n')?;
            let mut fields = head.splitn(4, '\x1f').map(String::from);
            let (oid, author) = (fields.next()?, fields.next()?);
            let time = fields.next()?.parse().ok()?;
            let summary = fields.next()?;
            let mut change = changes.trim().lines().next()?.split('\t');
            let code = change.next()?;
            let first = change.next()?.to_string();
            let (path, old_path) = match change.next() {
                Some(new) => (new.to_string(), Some(first)),
                None => (first, None),
            };
            let status = match code.as_bytes().first()? {
                b'A' => "added",
                b'D' => "deleted",
                b'R' => "renamed",
                _ => "modified",
            };
            Some(FileCommit {
                oid,
                author,
                time,
                summary,
                file: FileChange {
                    path,
                    old_path,
                    status,
                    staged: false,
                },
            })
        })
        .collect()
}
