import { useState } from "react";
import { useLoad } from "../../application/useLoad";
import { useStored } from "../../application/useStored";
import { desktop, git } from "../../container";
import type { FileChange, FileTarget, RepoStatus } from "../../domain/git";
import { FileInspector } from "./FileInspector";
import { FileRow } from "./FileRow";
import { Mascot } from "./Mascot";
import { Splitter } from "./Splitter";

const MESSAGE = 110;
const FILES = 130;

interface Shared {
  onOpenCommit(oid: string, path: string): void;
  onPopOut(target: FileTarget): void;
}

function CommitView({ path, oid, focus, ...shared }: Shared & { path: string; oid: string; focus: string | null }) {
  const [detail, error] = useLoad(() => git.commitDetail(path, oid), oid);
  const [picked, setPicked] = useState<FileChange | null>(null);
  const [messageSize, setMessageSize] = useStored("size.message", MESSAGE);
  const [filesSize, setFilesSize] = useStored("size.files", FILES);

  if (error) return <p className="empty text-bad">{error}</p>;
  if (!detail) return null;
  const file = picked ?? detail.files.find((f) => f.path === focus) ?? detail.files[0];
  return (
    <>
      <div className="min-h-12 overflow-y-auto p-3 select-text" style={{ flex: `0 1 ${messageSize}px` }}>
        <p className="break-words whitespace-pre-wrap">{detail.message}</p>
        <p className="mt-2 text-[12px] text-muted">
          {detail.author} &lt;{detail.email}&gt; · <span className="font-mono">{oid.slice(0, 10)}</span>
        </p>
      </div>
      <Splitter label="Tamaño del mensaje" axis="y" target="previous" initial={MESSAGE} min={48} onSize={setMessageSize} />
      <ul className="min-h-12 overflow-y-auto py-1" style={{ flex: `0 1 ${filesSize}px` }}>
        {detail.files.map((f) => (
          <li key={f.path} className="flex">
            <FileRow
              file={f}
              current={f === file}
              onClick={() => setPicked(f)}
              onContextMenu={(e) => {
                e.preventDefault();
                desktop.menu([desktop.revealItem(path, f.path)]);
              }}
            />
          </li>
        ))}
        {!detail.files.length && <li className="px-3 text-muted">Sin archivos modificados.</li>}
      </ul>
      <Splitter label="Tamaño de la lista de archivos" axis="y" target="previous" initial={FILES} min={48} onSize={setFilesSize} />
      <div className="flex min-h-32 flex-1 flex-col">{file && <FileInspector key={file.path} target={{ path, file, oid }} version={oid} {...shared} />}</div>
    </>
  );
}

/** Cambios de un commit (`oid`) o de un archivo del directorio de trabajo (`file`). */
export function DiffViewer({ status, oid, file, focus, ...shared }: Shared & { status: RepoStatus; oid: string | null; file: FileChange | null; focus: string | null }) {
  if (oid) return <CommitView key={`${oid}${focus}`} path={status.path} oid={oid} focus={focus} {...shared} />;
  if (!file)
    return (
      <div className="m-auto flex max-w-64 flex-col items-center gap-3 p-4 text-center text-muted">
        <Mascot size={96} />
        <p>Elige un commit del historial o un archivo modificado para ver sus diferencias.</p>
      </div>
    );
  // `status` cambia en cada recarga, así que el archivo se vuelve a leer del disco.
  return <FileInspector key={`${file.staged}${file.path}`} target={{ path: status.path, file, oid: null }} version={status} head={status.head} {...shared} />;
}
