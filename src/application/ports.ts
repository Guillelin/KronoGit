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
}

/** GET a la API del host, autenticado con la credencial guardada en Git. */
export type HostRequest = (path: string, ...args: Parameters<HostGet>) => Promise<string>;
