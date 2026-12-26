//! Comandos que la interfaz invoca. Solo traducen argumentos y delegan.

use std::sync::Arc;

use tauri::State;

use crate::application::accounts::AccountService;
use crate::application::ports::HostApi;
use crate::application::repository::RepositoryService;
use crate::domain::models::*;
use crate::domain::Res;
use crate::infrastructure::{context_menu, reveal};

pub struct App {
    pub repos: RepositoryService,
    pub accounts: AccountService,
    pub hosts: Arc<dyn HostApi>,
}

#[tauri::command(async)]
pub fn repo_status(app: State<App>, path: String) -> Res<RepoStatus> {
    app.repos.reader.status(&path)
}

#[tauri::command(async)]
pub fn list_refs(app: State<App>, path: String) -> Res<Refs> {
    app.repos.reader.refs(&path)
}

#[tauri::command(async)]
pub fn commit_graph(app: State<App>, path: String, limit: usize) -> Res<Graph> {
    app.repos.graph(&path, limit)
}

#[tauri::command(async)]
pub fn commit_detail(app: State<App>, path: String, oid: String) -> Res<CommitDetail> {
    app.repos.reader.commit_detail(&path, &oid)
}

#[tauri::command(async)]
pub fn file_diff(
    app: State<App>,
    path: String,
    file: String,
    old_file: Option<String>,
    staged: bool,
    oid: Option<String>,
) -> Res<FileDiff> {
    let target = DiffTarget {
        file,
        old_file,
        staged,
        oid,
    };
    app.repos.reader.file_diff(&path, &target)
}

#[tauri::command(async)]
pub fn file_blame(app: State<App>, path: String, file: String, oid: Option<String>) -> Res<Blame> {
    app.repos.git.blame(&path, &file, oid.as_deref())
}

#[tauri::command(async)]
pub fn file_history(
    app: State<App>,
    path: String,
    file: String,
    oid: Option<String>,
) -> Res<Vec<FileCommit>> {
    app.repos.git.file_history(&path, &file, oid.as_deref())
}

#[tauri::command(async)]
pub fn git_fetch(app: State<App>, path: String) -> Res<()> {
    app.repos.fetch(&path)
}

#[tauri::command(async)]
pub fn git_pull(app: State<App>, path: String) -> Res<Option<String>> {
    app.repos.pull(&path)
}

#[tauri::command(async)]
pub fn git_push(app: State<App>, path: String) -> Res<()> {
    app.repos.push(&path)
}

#[tauri::command(async)]
pub fn git_sync(app: State<App>, path: String) -> Res<Option<String>> {
    app.repos.sync(&path)
}

#[tauri::command(async)]
pub fn git_clone(app: State<App>, url: String, parent: String) -> Res<String> {
    app.repos.clone_repo(&url, &parent)
}

#[tauri::command(async)]
pub fn stage(app: State<App>, path: String, files: Vec<String>) -> Res<()> {
    app.repos.stage(&path, &files)
}

#[tauri::command(async)]
pub fn stash_files(app: State<App>, path: String, files: Vec<String>) -> Res<()> {
    app.repos.stash_files(&path, &files)
}

#[tauri::command(async)]
pub fn ignore_files(app: State<App>, path: String, files: Vec<String>, by_name: bool) -> Res<()> {
    app.repos.ignore(&path, &files, by_name)
}

#[tauri::command(async)]
pub fn create_tag(app: State<App>, path: String, name: String, message: String, push: bool) -> Res<()> {
    app.repos.create_tag(&path, &name, &message, push)
}

#[tauri::command(async)]
pub fn unstage(app: State<App>, path: String, files: Vec<String>) -> Res<()> {
    app.repos.unstage(&path, &files)
}

#[tauri::command(async)]
pub fn commit(app: State<App>, path: String, message: String) -> Res<()> {
    app.repos.commit(&path, &message)
}

/// Lo que pidió el menú del clic derecho: `kronogit --guardar <ruta>` o `--versiones <ruta>`.
#[tauri::command]
pub fn launch_target() -> Option<(String, String)> {
    let mut args = std::env::args().skip(1);
    let action = args.next()?.strip_prefix("--")?.to_string();
    let path = std::path::absolute(args.next()?).ok()?;
    Some((action, path.to_string_lossy().into()))
}

#[tauri::command(async)]
pub fn quick_target(app: State<App>, path: String) -> Res<Target> {
    app.repos.target(&path)
}

#[tauri::command(async)]
pub fn save_version(app: State<App>, path: String, note: String, author: String) -> Res<()> {
    app.repos.save_version(&path, &note, &author)
}

#[tauri::command(async)]
pub fn restore_copy(app: State<App>, path: String, oid: String, file: String) -> Res<String> {
    app.repos.restore_copy(&path, &oid, &file)
}

#[tauri::command(async)]
pub fn reveal(path: String, file: Option<String>) -> Res<()> {
    reveal::reveal(&path, file.as_deref())
}

#[tauri::command(async)]
pub fn open_release(tag: String) -> Res<()> {
    reveal::open_release(&tag)
}

#[tauri::command(async)]
pub fn set_context_menu(enabled: bool) -> Res<()> {
    context_menu::set(enabled)
}

#[tauri::command(async)]
pub fn switch_branch(
    app: State<App>,
    path: String,
    name: String,
    remote: bool,
    auto_stash: bool,
) -> Res<Option<String>> {
    app.repos.switch_branch(&path, &name, remote, auto_stash)
}

#[tauri::command(async)]
pub fn stash_pop(app: State<App>, path: String, oid: String) -> Res<()> {
    app.repos.stash_pop(&path, &oid)
}

#[tauri::command]
pub async fn host_get(
    app: State<'_, App>,
    path: String,
    url: String,
    accept: String,
) -> Res<String> {
    app.hosts.get(path, url, accept).await
}

#[tauri::command(async)]
pub fn azure_orgs(app: State<App>) -> Vec<String> {
    app.accounts.store.azure_orgs()
}

#[tauri::command(async)]
pub fn credential_exists(app: State<App>, url: String) -> Res<bool> {
    app.accounts.exists(&url)
}

#[tauri::command(async)]
pub fn credential_login(app: State<App>, url: String) -> Res<()> {
    app.accounts.login(&url)
}

#[tauri::command(async)]
pub fn credential_logout(app: State<App>, url: String) -> Res<()> {
    app.accounts.logout(&url)
}

#[tauri::command(async)]
pub fn github_accounts(app: State<App>) -> Res<Vec<String>> {
    app.accounts.store.github_accounts()
}

#[tauri::command(async)]
pub fn github_login(app: State<App>) -> Res<()> {
    app.accounts.github_login()
}

#[tauri::command(async)]
pub fn github_logout(app: State<App>, name: String) -> Res<()> {
    app.accounts.github_logout(&name)
}
