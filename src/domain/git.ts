// Espejo de las estructuras serializadas en src-tauri/src/domain/models.rs.

export type ChangeStatus = "added" | "modified" | "deleted" | "renamed" | "untracked" | "conflicted";

export interface FileChange {
  path: string;
  oldPath: string | null;
  status: ChangeStatus;
  staged: boolean;
}

export interface RepoStatus {
  path: string;
  name: string;
  branch: string | null;
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  inProgress: boolean;
  /** Remoto al que sube la rama: su upstream o el predeterminado. */
  remote: string | null;
  remoteUrl: string | null;
  files: FileChange[];
}

export interface NamedRef {
  name: string;
  oid: string;
}

export interface Refs {
  local: NamedRef[];
  remote: NamedRef[];
  tags: NamedRef[];
  stashes: NamedRef[];
}

export interface Edge {
  from: number;
  to: number;
  color: number;
}

export interface RefLabel {
  name: string;
  kind: "head" | "local" | "remote" | "tag";
}

export interface CommitInfo {
  oid: string;
  summary: string;
  author: string;
  time: number;
  refs: RefLabel[];
  lane: number;
  color: number;
  top: Edge[];
  bottom: Edge[];
}

export interface Graph {
  commits: CommitInfo[];
  hasMore: boolean;
}

export interface CommitDetail {
  message: string;
  author: string;
  email: string;
  files: FileChange[];
}

export interface DiffLine {
  kind: "+" | "-" | " ";
  old: number | null;
  new: number | null;
  text: string;
}

export interface FileDiff {
  binary: boolean;
  truncated: boolean;
  hunks: { header: string; lines: DiffLine[] }[];
}

export interface BlameCommit {
  author: string;
  time: number;
  summary: string;
  /** Ruta que tenía el archivo en ese commit. */
  path: string;
}

export interface Blame {
  commits: Record<string, BlameCommit>;
  lines: { oid: string; text: string }[];
  truncated: boolean;
}

/** Git marca con un OID de ceros las líneas sin confirmar. */
export const isUncommitted = (oid: string) => /^0+$/.test(oid);

export interface FileCommit {
  oid: string;
  author: string;
  time: number;
  summary: string;
  file: FileChange;
}

/** Un archivo en un commit o, con `oid` nulo, en el directorio de trabajo. */
export interface FileTarget {
  path: string;
  file: FileChange;
  oid: string | null;
}

/** La carpeta o archivo sobre el que se abrió la ventana sencilla. */
export interface Target {
  root: string | null;
  scope: string;
  name: string;
  folder: boolean;
  needsAuthor: boolean;
  files: FileChange[];
}
