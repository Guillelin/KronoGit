//! Lectura local con libgit2.

use std::collections::HashMap;

use git2::{
    BranchType, Delta, Diff, DiffFindOptions, DiffOptions, ErrorCode, Oid, Patch, Repository,
    RepositoryState, Sort, Status, StatusOptions,
};

use crate::application::ports::RepositoryReader;
use crate::domain::models::*;
use crate::domain::Res;

const MAX_DIFF_LINES: usize = 5000;

pub struct Git2Reader;

fn err(e: git2::Error) -> String {
    e.message().to_string()
}

fn open(path: &str) -> Res<Repository> {
    Repository::discover(path)
        .map_err(|e| format!("No se pudo abrir el repositorio «{path}»: {}", e.message()))
}

impl RepositoryReader for Git2Reader {
    fn root(&self, path: &str) -> Res<String> {
        root(&open(path)?)
    }

    fn status(&self, path: &str) -> Res<RepoStatus> {
        let repo = open(path)?;
        let root = repo
            .workdir()
            .ok_or("Los repositorios bare no están soportados")?;
        let head = match repo.head() {
            Ok(h) => h.target(),
            Err(e) if matches!(e.code(), ErrorCode::UnbornBranch | ErrorCode::NotFound) => None,
            Err(e) => return Err(err(e)),
        };
        let branch = current_branch(&repo);

        let (mut upstream, mut ahead, mut behind) = (None, 0, 0);
        if let (Some(name), Some(local)) = (&branch, head) {
            if let Ok(up) = repo
                .find_branch(name, BranchType::Local)
                .and_then(|b| b.upstream())
            {
                if let Some(target) = up.get().target() {
                    (ahead, behind) = repo.graph_ahead_behind(local, target).map_err(err)?;
                    upstream = Some(String::from_utf8_lossy(up.name_bytes().map_err(err)?).into());
                }
            }
        }

        let remote = default_remote(&repo, branch.as_deref());
        Ok(RepoStatus {
            name: root
                .file_name()
                .map_or_else(|| path.to_string(), |n| n.to_string_lossy().into()),
            path: root.to_string_lossy().trim_end_matches('/').to_string(),
            head: head.map(|o| o.to_string()),
            remote_url: remote
                .as_ref()
                .and_then(|r| repo.find_remote(r).ok())
                .map(|r| String::from_utf8_lossy(r.url_bytes()).into()),
            remote,
            branch,
            upstream,
            ahead,
            behind,
            in_progress: repo.state() != RepositoryState::Clean,
            files: changes(&repo)?,
        })
    }

    fn refs(&self, path: &str) -> Res<Refs> {
        let mut refs = read_refs(&open(path)?)?;
        refs.stashes = self.stashes(path)?;
        Ok(refs)
    }

    fn stashes(&self, path: &str) -> Res<Vec<Named>> {
        let mut out = vec![];
        open(path)?
            .stash_foreach(|_, msg, oid| {
                out.push(Named {
                    name: msg.to_string(),
                    oid: oid.to_string(),
                });
                true
            })
            .map_err(err)?;
        Ok(out)
    }

    fn history(&self, path: &str, limit: usize) -> Res<(Vec<Commit>, bool)> {
        let repo = open(path)?;
        let refs = read_refs(&repo)?;
        let mut labels: HashMap<String, Vec<RefLabel>> = HashMap::new();
        let mut walk = repo.revwalk().map_err(err)?;
        walk.set_sorting(Sort::TOPOLOGICAL | Sort::TIME)
            .map_err(err)?;

        if let Some(oid) = repo.head().ok().and_then(|h| h.target()) {
            walk.push(oid).map_err(err)?;
            labels.entry(oid.to_string()).or_default().push(RefLabel {
                name: "HEAD".into(),
                kind: "head",
            });
        }
        for (kind, list) in [
            ("local", refs.local),
            ("remote", refs.remote),
            ("tag", refs.tags),
        ] {
            for r in list {
                walk.push(Oid::from_str(&r.oid).map_err(err)?)
                    .map_err(err)?;
                labels
                    .entry(r.oid)
                    .or_default()
                    .push(RefLabel { name: r.name, kind });
            }
        }

        let mut oids: Vec<Oid> = walk
            .take(limit + 1)
            .collect::<Result<_, _>>()
            .map_err(err)?;
        let has_more = oids.len() > limit;
        oids.truncate(limit);

        let commits = oids
            .into_iter()
            .map(|oid| {
                let c = repo.find_commit(oid).map_err(err)?;
                let author = String::from_utf8_lossy(c.author().name_bytes()).into_owned();
                Ok(Commit {
                    parents: c.parent_ids().map(|p| p.to_string()).collect(),
                    summary: String::from_utf8_lossy(c.summary_bytes().unwrap_or_default()).into(),
                    author,
                    time: c.time().seconds(),
                    refs: labels.remove(&oid.to_string()).unwrap_or_default(),
                    oid: oid.to_string(),
                })
            })
            .collect::<Res<_>>()?;
        Ok((commits, has_more))
    }

    fn commit_detail(&self, path: &str, oid: &str) -> Res<CommitDetail> {
        let repo = open(path)?;
        let mut diff = commit_diff(&repo, oid, &mut DiffOptions::new())?;
        find_renames(&mut diff)?;
        let commit = repo
            .find_commit(Oid::from_str(oid).map_err(err)?)
            .map_err(err)?;
        let author = commit.author();
        Ok(CommitDetail {
            message: String::from_utf8_lossy(commit.message_bytes())
                .trim()
                .into(),
            author: String::from_utf8_lossy(author.name_bytes()).into(),
            email: String::from_utf8_lossy(author.email_bytes()).into(),
            files: diff.deltas().map(|d| change(&d, false)).collect(),
        })
    }

    fn file_diff(&self, path: &str, target: &DiffTarget) -> Res<FileDiff> {
        let DiffTarget {
            file,
            old_file,
            staged,
            oid,
        } = target;
        let repo = open(path)?;
        let mut opts = DiffOptions::new();
        opts.pathspec(file)
            .map_err(err)?
            .disable_pathspec_match(true);
        if let Some(old) = old_file {
            opts.pathspec(old).map_err(err)?;
        }
        let mut diff = if let Some(oid) = oid {
            commit_diff(&repo, oid, &mut opts)?
        } else if *staged {
            let head = repo.head().ok().and_then(|h| h.peel_to_tree().ok());
            repo.diff_tree_to_index(head.as_ref(), None, Some(&mut opts))
                .map_err(err)?
        } else {
            opts.include_untracked(true)
                .recurse_untracked_dirs(true)
                .show_untracked_content(true);
            repo.diff_index_to_workdir(None, Some(&mut opts))
                .map_err(err)?
        };
        if old_file.is_some() {
            find_renames(&mut diff)?;
        }

        let mut out = FileDiff::default();
        let mut total = 0;
        for i in 0..diff.deltas().len() {
            let Some(patch) = Patch::from_diff(&diff, i).map_err(err)? else {
                out.binary = true;
                continue;
            };
            out.binary |= patch.delta().flags().is_binary();
            for h in 0..patch.num_hunks() {
                let (hunk, count) = patch.hunk(h).map_err(err)?;
                let mut lines = vec![];
                for l in 0..count {
                    if total == MAX_DIFF_LINES {
                        out.truncated = true;
                        break;
                    }
                    let line = patch.line_in_hunk(h, l).map_err(err)?;
                    // Descarta los avisos "\ No newline at end of file".
                    if !matches!(line.origin(), '+' | '-' | ' ') {
                        continue;
                    }
                    total += 1;
                    lines.push(DiffLine {
                        kind: line.origin(),
                        old: line.old_lineno(),
                        new: line.new_lineno(),
                        text: String::from_utf8_lossy(line.content())
                            .trim_end_matches(['\r', '\n'])
                            .into(),
                    });
                }
                out.hunks.push(Hunk {
                    header: String::from_utf8_lossy(hunk.header()).trim_end().into(),
                    lines,
                });
                if out.truncated {
                    return Ok(out);
                }
            }
        }
        Ok(out)
    }

    fn local_branch(&self, path: &str, remote_branch: &str) -> Res<(String, bool)> {
        let repo = open(path)?;
        let remote = repo
            .branch_remote_name(&format!("refs/remotes/{remote_branch}"))
            .map_err(err)?;
        let local = remote_branch[remote.len()..].trim_start_matches('/');
        let exists = repo.find_branch(local, BranchType::Local).is_ok();
        Ok((local.to_string(), exists))
    }
}

fn root(repo: &Repository) -> Res<String> {
    let dir = repo
        .workdir()
        .ok_or("Los repositorios bare no están soportados")?;
    Ok(dir.to_string_lossy().trim_end_matches('/').to_string())
}

/// Nombre de la rama actual, también si aún no tiene commits.
fn current_branch(repo: &Repository) -> Option<String> {
    let head = repo.find_reference("HEAD").ok()?;
    let target = String::from_utf8_lossy(head.symbolic_target_bytes()?).into_owned();
    target.strip_prefix("refs/heads/").map(String::from)
}

/// Remoto de la rama; si no tiene, `origin` o el primero que exista.
fn default_remote(repo: &Repository, branch: Option<&str>) -> Option<String> {
    let configured = branch.and_then(|b| {
        repo.config()
            .ok()?
            .get_string(&format!("branch.{b}.remote"))
            .ok()
    });
    configured.filter(|r| r != ".").or_else(|| {
        let remotes = repo.remotes().ok()?;
        let names: Vec<String> = remotes
            .iter()
            .filter_map(|n| n.ok().map(String::from))
            .collect();
        names
            .iter()
            .find(|n| *n == "origin")
            .or(names.first())
            .cloned()
    })
}

fn changes(repo: &Repository) -> Res<Vec<FileChange>> {
    let mut opts = StatusOptions::new();
    opts.include_untracked(true)
        .recurse_untracked_dirs(true)
        .renames_head_to_index(true);
    let mut files = vec![];
    for entry in repo.statuses(Some(&mut opts)).map_err(err)?.iter() {
        let s = entry.status();
        let path = String::from_utf8_lossy(entry.path_bytes()).into_owned();
        if s.contains(Status::CONFLICTED) {
            files.push(FileChange {
                path,
                old_path: None,
                status: "conflicted",
                staged: false,
            });
            continue;
        }
        if let Some(d) = entry.head_to_index() {
            files.push(change(&d, true));
        }
        if let Some(d) = entry.index_to_workdir() {
            files.push(change(&d, false));
        }
    }
    Ok(files)
}

fn change(d: &git2::DiffDelta, staged: bool) -> FileChange {
    let text = |f: git2::DiffFile| {
        f.path_bytes()
            .map(|b| String::from_utf8_lossy(b).into_owned())
    };
    let old = text(d.old_file());
    let path = text(d.new_file()).or(old.clone()).unwrap_or_default();
    let status = match d.status() {
        Delta::Added => "added",
        Delta::Deleted => "deleted",
        Delta::Renamed => "renamed",
        Delta::Untracked => "untracked",
        Delta::Conflicted => "conflicted",
        _ => "modified",
    };
    FileChange {
        old_path: old.filter(|_| status == "renamed"),
        path,
        status,
        staged,
    }
}

fn read_refs(repo: &Repository) -> Res<Refs> {
    let mut refs = Refs::default();
    for r in repo.references().map_err(err)? {
        let r = r.map_err(err)?;
        let full = String::from_utf8_lossy(r.name_bytes()).into_owned();
        // Omite refs simbólicas como origin/HEAD.
        if r.symbolic_target_bytes().is_some() {
            continue;
        }
        let Ok(commit) = r.peel_to_commit() else {
            continue;
        };
        let (list, name) = if let Some(n) = full.strip_prefix("refs/heads/") {
            (&mut refs.local, n)
        } else if let Some(n) = full.strip_prefix("refs/remotes/") {
            (&mut refs.remote, n)
        } else if let Some(n) = full.strip_prefix("refs/tags/") {
            (&mut refs.tags, n)
        } else {
            continue;
        };
        list.push(Named {
            name: name.into(),
            oid: commit.id().to_string(),
        });
    }
    Ok(refs)
}

/// Diff contra el primer padre (o el árbol vacío en el commit raíz).
fn commit_diff<'r>(repo: &'r Repository, oid: &str, opts: &mut DiffOptions) -> Res<Diff<'r>> {
    let commit = repo
        .find_commit(Oid::from_str(oid).map_err(err)?)
        .map_err(err)?;
    let parent = match commit.parent(0) {
        Ok(p) => Some(p.tree().map_err(err)?),
        Err(_) => None,
    };
    repo.diff_tree_to_tree(
        parent.as_ref(),
        Some(&commit.tree().map_err(err)?),
        Some(opts),
    )
    .map_err(err)
}

fn find_renames(diff: &mut Diff) -> Res<()> {
    diff.find_similar(Some(DiffFindOptions::new().renames(true)))
        .map_err(err)
}
