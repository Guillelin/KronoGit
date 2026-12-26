mod application;
mod commands;
mod domain;
mod infrastructure;
#[cfg(test)]
mod tests;

use std::sync::Arc;

use application::accounts::AccountService;
use application::repository::RepositoryService;
use infrastructure::credentials::GitCredentials;
use infrastructure::git2_reader::Git2Reader;
use infrastructure::git_cli::GitCli;
use infrastructure::host_client::HostClient;
use tauri::Manager;

/// Raíz de composición: el único lugar que une los casos de uso con sus adaptadores.
fn compose() -> commands::App {
    let store = Arc::new(GitCredentials);
    let hosts = Arc::new(HostClient::new(store.clone()));
    commands::App {
        repos: RepositoryService {
            reader: Box::new(Git2Reader),
            git: Box::new(GitCli),
        },
        accounts: AccountService {
            store,
            hosts: hosts.clone(),
        },
        hosts,
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(compose())
        .setup(|app| {
            // Desde el clic derecho basta una ventana pequeña.
            if commands::launch_target().is_some_and(|(action, _)| action != "abrir") {
                if let Some(window) = app.get_webview_window("main") {
                    let size = tauri::LogicalSize::new(520.0, 640.0);
                    window.set_min_size(Some(size))?;
                    window.set_size(size)?;
                    window.center()?;
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::repo_status,
            commands::list_refs,
            commands::commit_graph,
            commands::commit_detail,
            commands::file_diff,
            commands::file_blame,
            commands::file_history,
            commands::git_fetch,
            commands::git_pull,
            commands::git_push,
            commands::git_sync,
            commands::git_clone,
            commands::stage,
            commands::unstage,
            commands::commit,
            commands::switch_branch,
            commands::stash_pop,
            commands::launch_target,
            commands::quick_target,
            commands::save_version,
            commands::restore_copy,
            commands::reveal,
            commands::open_release,
            commands::stash_files,
            commands::ignore_files,
            commands::create_tag,
            commands::set_context_menu,
            commands::host_get,
            commands::azure_orgs,
            commands::credential_exists,
            commands::credential_login,
            commands::credential_logout,
            commands::github_accounts,
            commands::github_login,
            commands::github_logout,
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar KronoGit");
}
