import type { ChangeStatus, FileChange } from "../../domain/git";

const marks: Record<ChangeStatus, [letter: string, color: string, label: string]> = {
  added: ["A", "text-ok", "Añadido"],
  untracked: ["N", "text-ok", "Nuevo"],
  modified: ["M", "text-warn", "Modificado"],
  renamed: ["R", "text-accent", "Renombrado"],
  deleted: ["D", "text-bad", "Eliminado"],
  conflicted: ["!", "text-bad", "En conflicto"],
};

export function FileRow({ file, current, onClick, onContextMenu }: { file: FileChange; current: boolean; onClick(e: React.MouseEvent): void; onContextMenu?(e: React.MouseEvent): void }) {
  const [letter, color, label] = marks[file.status];
  const slash = file.path.lastIndexOf("/") + 1;
  return (
    <button className="row h-7 min-w-0 flex-1" aria-current={current} title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path} onClick={onClick} onContextMenu={onContextMenu}>
      <span className="shrink-0">{file.path.slice(slash)}</span>
      <span className="truncate text-[12px] text-muted">{file.path.slice(0, slash)}</span>
      <span className={`ml-auto font-mono text-[12px] ${color}`} title={label}>
        {letter}
      </span>
    </button>
  );
}
