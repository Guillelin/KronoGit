import type { Blame, CommitDetail, FileCommit, FileDiff, FileTarget, Graph, Refs, RepoStatus, Target } from "../domain/git";
import type { HostGet } from "../domain/hosting";

/** Aviso para el usuario; los errores llegan como rechazo de la promesa. */
export type Warning = string | null;

export interface GitGateway {
  status(path: string): Promise<RepoStatus>;
  refs(path: string): Promise<Refs>;
  graph(path: string, limit: number): Promise<Graph>;
  commitDetail(path: string, oid: string): Promise<CommitDetail>;
  diff(target: FileTarget): Promise<FileDiff>;
  blame(target: FileTarget): Promise<Blame>;
  fileHistory(target: FileTarget): Promise<FileCommit[]>;
  fetch(path: string): Promise<void>;
  pull(path: string): Promise<Warning>;
  push(path: string): Promise<void>;
  sync(path: string): Promise<Warning>;
  clone(url: string, parent: string): Promise<string>;
  stage(path: string, files: string[]): Promise<void>;
  unstage(path: string, files: string[]): Promise<void>;
  commit(path: string, message: string): Promise<void>;
  switchBranch(path: string, name: string, remote: boolean, autoStash: boolean): Promise<Warning>;
  stashPop(path: string, oid: string): Promise<void>;
  target(path: string): Promise<Target>;
  saveVersion(path: string, note: string, author: string): Promise<void>;
  /** Devuelve la ruta de la copia creada. */
  restoreCopy(root: string, oid: string, file: string): Promise<string>;
  /** Guarda en un stash solo estos archivos. */
  stashFiles(path: string, files: string[]): Promise<void>;
  /** Etiqueta anotada en HEAD; con `push`, la sube al remoto de la rama. */
  createTag(path: string, name: string, message: string, push: boolean): Promise<void>;
  /** Añade los archivos al .gitignore: su ruta exacta o, con `byName`, su nombre en cualquier carpeta. */
  ignore(path: string, files: string[], byName: boolean): Promise<void>;
}

export interface GitHubAccountsGateway {
  accounts(): Promise<string[]>;
  login(): Promise<void>;
  logout(name: string): Promise<void>;
}

/** Credencial de cualquier host HTTPS. */
export interface CredentialsGateway {
  /** Organizaciones de Azure DevOps con credencial en Windows; vacío en otros sistemas. */
  azureOrgs(): Promise<string[]>;
  exists(url: string): Promise<boolean>;
  login(url: string): Promise<void>;
  logout(url: string): Promise<void>;
}

/** Opción de un menú contextual; `null` es un separador. */
export type MenuEntry = { text: string; enabled?: boolean; action(): void } | null;

export interface DesktopGateway {
  version(): Promise<string>;
  /** Acción y ruta pedidas desde el menú del clic derecho. */
  launchTarget(): Promise<[action: string, path: string] | null>;
  setContextMenu(enabled: boolean): Promise<void>;
  /** Mientras esté activo, la X de la ventana llama a `handler` en vez de cerrarla. Devuelve cómo desactivarlo. */
  interceptClose(handler: () => void): () => void;
  pickFolder(): Promise<string | null>;
  setTheme(theme: "dark" | "light"): void;
  /** Abre el archivo en una ventana propia. */
  openFileWindow(target: FileTarget): Promise<void>;
  /** Muestra un menú contextual nativo donde está el ratón. */
  menu(entries: MenuEntry[]): void;
  /** Abre en el navegador la página de la versión `tag` de KronoGit. */
  openRelease(tag: string): Promise<void>;
  /** Opción de menú que abre `root`, o la carpeta de `file` con él seleccionado. */
  revealItem(root: string, file?: string): MenuEntry;
}

/** GET a la API del host, autenticado con la credencial guardada en Git. */
export type HostRequest = (path: string, ...args: Parameters<HostGet>) => Promise<string>;
