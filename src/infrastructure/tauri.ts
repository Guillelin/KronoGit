import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { Menu } from "@tauri-apps/api/menu";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import type { CredentialsGateway, DesktopGateway, GitGateway, GitHubAccountsGateway, HostRequest } from "../application/ports";

export const git: GitGateway = {
  status: (path) => invoke("repo_status", { path }),
  refs: (path) => invoke("list_refs", { path }),
  graph: (path, limit) => invoke("commit_graph", { path, limit }),
  commitDetail: (path, oid) => invoke("commit_detail", { path, oid }),
  diff: ({ path, file, oid }) => invoke("file_diff", { path, file: file.path, oldFile: file.oldPath, staged: file.staged, oid }),
  blame: ({ path, file, oid }) => invoke("file_blame", { path, file: file.path, oid }),
  fileHistory: ({ path, file, oid }) => invoke("file_history", { path, file: file.path, oid }),

  fetch: (path) => invoke("git_fetch", { path }),
  pull: (path) => invoke("git_pull", { path }),
  push: (path) => invoke("git_push", { path }),
  sync: (path) => invoke("git_sync", { path }),
  clone: (url, parent) => invoke("git_clone", { url, parent }),

  stage: (path, files) => invoke("stage", { path, files }),
  unstage: (path, files) => invoke("unstage", { path, files }),
  commit: (path, message) => invoke("commit", { path, message }),
  switchBranch: (path, name, remote, autoStash) => invoke("switch_branch", { path, name, remote, autoStash }),
  stashPop: (path, oid) => invoke("stash_pop", { path, oid }),
  target: (path) => invoke("quick_target", { path }),
  saveVersion: (path, note, author) => invoke("save_version", { path, note, author }),
  restoreCopy: (root, oid, file) => invoke("restore_copy", { path: root, oid, file }),
  stashFiles: (path, files) => invoke("stash_files", { path, files }),
  createTag: (path, name, message, push) => invoke("create_tag", { path, name, message, push }),
  ignore: (path, files, byName) => invoke("ignore_files", { path, files, byName }),
};

export const github: GitHubAccountsGateway = {
  accounts: () => invoke("github_accounts"),
  login: () => invoke("github_login"),
  logout: (name) => invoke("github_logout", { name }),
};

export const credentials: CredentialsGateway = {
  azureOrgs: () => invoke("azure_orgs"),
  exists: (url) => invoke("credential_exists", { url }),
  login: (url) => invoke("credential_login", { url }),
  logout: (url) => invoke("credential_logout", { url }),
};

export const hostGet: HostRequest = (path, url, accept = "application/json") => invoke("host_get", { path, url, accept });

export const desktop: DesktopGateway = {
  version: getVersion,
  launchTarget: () => invoke("launch_target"),
  setContextMenu: (enabled) => invoke("set_context_menu", { enabled }),
  interceptClose: (handler) => {
    const listening = getCurrentWindow().onCloseRequested((event) => {
      event.preventDefault();
      handler();
    });
    return () => void listening.then((stop) => stop());
  },
  pickFolder: () => open({ directory: true }),
  openRelease: (tag) => invoke("open_release", { tag }),
  menu: (entries) => void Menu.new({ items: entries.map((e) => e ?? { item: "Separator" as const }) }).then((menu) => menu.popup()),
  revealItem: (root, file) => {
    const where = navigator.userAgent.includes("Mac") ? "Finder" : "el explorador";
    return { text: file ? `Mostrar en ${where}` : `Abrir carpeta en ${where}`, action: () => void invoke("reveal", { path: root, file }).catch(alert) };
  },
  setTheme: (theme) => void getCurrentWindow().setTheme(theme),
  openFileWindow: (target) =>
    new Promise((resolve, reject) => {
      // El prefijo `diff-` le da los permisos de capabilities/diff.json.
      const view = new WebviewWindow(`diff-${Date.now()}`, {
        url: `index.html?file=${encodeURIComponent(JSON.stringify(target))}`,
        title: `${target.file.path} - KronoGit`,
        width: 1200,
        height: 800,
        minWidth: 600,
        minHeight: 400,
      });
      void view.once("tauri://created", () => resolve());
      void view.once<string>("tauri://error", (e) => reject(e.payload));
    }),
};
