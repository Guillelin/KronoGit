import { Cloud, Folder, GitBranch } from "lucide-react";
import { useState } from "react";
import { useLoad } from "../application/useLoad";
import { git } from "../container";
import type { FileChange, RepoStatus, Target } from "../domain/git";
import { Mascot } from "./components/Mascot";
import { useTheme } from "./useTheme";

const LABELS: Record<FileChange["status"], string> = {
  added: "Nuevo",
  untracked: "Nuevo",
  modified: "Cambiado",
  deleted: "Borrado",
  renamed: "Renombrado",
  conflicted: "En conflicto",
};

const when = (time: number) => new Date(time * 1000).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });

interface Version {
  oid: string;
  time: number;
  summary: string;
  author: string;
  /** Solo al ver un archivo: su ruta en esa versión. */
  file?: FileChange;
}

async function versions(target: Target): Promise<Version[]> {
  const { root, scope } = target;
  if (!root) return [];
  if (!target.folder) return git.fileHistory({ path: root, file: { path: scope, oldPath: null, status: "modified", staged: false }, oid: null });
  // shortcut: en una subcarpeta lista las versiones de todo el proyecto; filtrar en el backend si estorba.
  return (await git.graph(root, 100)).commits;
}

/** La dirección sin usuario ni token, que no deben verse en pantalla. */
const address = (url: string) => url.replace(/^(\w+:\/\/)[^@/]*@/, "$1");

/** A qué apunta la carpeta: repositorio en internet, rama y ubicación en el equipo. */
function Location({ status }: { status: RepoStatus }) {
  const rows = [
    [Cloud, "Repositorio", status.remoteUrl ? address(status.remoteUrl) : "Solo en este equipo"],
    [GitBranch, "Rama", status.branch ?? "Sin rama"],
    [Folder, "Carpeta del proyecto", status.path],
  ] as const;
  return (
    <dl className="m-3 mb-0 shrink-0 space-y-1 rounded-lg border border-line bg-bg px-3 py-2 text-[12px]">
      {rows.map(([Icon, label, value]) => (
        <div key={label} className="flex items-start gap-2">
          <dt title={label}>
            <Icon size={13} className="mt-0.5 text-accent" aria-label={label} />
          </dt>
          <dd className="min-w-0 break-all select-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ventana del clic derecho: guardar versiones y recuperarlas, sin vocabulario de Git. */
export default function QuickWindow({ action, path }: { action: string; path: string }) {
  useTheme();
  const [tab, setTab] = useState(action === "versiones" ? "versiones" : action === "guardar" ? "guardar" : "compartir");
  const [round, setRound] = useState(0);
  const [data, loadError] = useLoad(async () => {
    const target = await git.target(path);
    const status = target.root ? await git.status(target.root) : null;
    return { target, status, list: await versions(target) };
  }, round);
  const [note, setNote] = useState("");
  const [author, setAuthor] = useState("");
  const [open, setOpen] = useState<{ oid: string; files: FileChange[] } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const target = data?.target;

  async function attempt(action: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (e) {
      setMessage(String(e));
    }
    setBusy(false);
  }

  const save = () =>
    attempt(async () => {
      await git.saveVersion(path, note, author);
      setNote("");
      setRound((r) => r + 1);
      return "Versión guardada.";
    });

  const restore = (oid: string, file: string) =>
    attempt(async () => `Copia creada, tu archivo actual no cambió:\n${await git.restoreCopy(target!.root!, oid, file)}`);

  const share = (run: (root: string) => Promise<string | null | void>) =>
    attempt(async () => {
      const warning = await run(target!.root!);
      setRound((r) => r + 1);
      return warning || "Listo.";
    });

  const showFiles = (oid: string) =>
    attempt(async () => {
      const { files } = await git.commitDetail(target!.root!, oid);
      setOpen({ oid, files: files.filter((f) => f.status !== "deleted" && f.path.startsWith(target!.scope)) });
      return "";
    });

  return (
    <div className="flex h-full flex-col bg-panel">
      <header className="flex shrink-0 items-center gap-3 border-b border-line p-3">
        <Mascot mood={busy ? "working" : "idle"} size={38} />
        <h1 className="truncate text-[15px] font-semibold" title={path}>
          {target?.name}
        </h1>
      </header>
      {data?.status && <Location status={data.status} />}
      <nav className="flex shrink-0 border-b border-line px-2">
        {[
          ["guardar", "Guardar versión"],
          ["versiones", "Ver versiones"],
          ["compartir", "Compartir"],
        ].map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} className="border-b-2 border-transparent px-3 py-2 text-muted aria-pressed:border-accent aria-pressed:text-ink" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {(message || loadError) && (
        <p role="status" className="max-h-32 shrink-0 overflow-y-auto bg-raised px-3 py-2 break-words whitespace-pre-wrap select-text">
          {message || loadError}
        </p>
      )}
      {!target ? (
        !loadError && <p className="empty">Cargando…</p>
      ) : tab === "guardar" ? (
        <form
          className="flex min-h-0 flex-1 flex-col gap-3 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {target.files.map((f) => (
              <li key={`${f.staged}${f.path}`} className="flex gap-2 py-0.5">
                <span className="w-24 shrink-0 text-muted">{LABELS[f.status]}</span>
                <span className="truncate" title={f.path}>
                  {f.path}
                </span>
              </li>
            ))}
            {!target.files.length && <li className="text-muted">{target.root ? "No hay cambios desde la última versión." : "Se guardará la primera versión de lo que hay aquí."}</li>}
          </ul>
          {target.needsAuthor && <input className="field" aria-label="Tu nombre" placeholder="Tu nombre" value={author} onChange={(e) => setAuthor(e.target.value)} />}
          <input className="field" aria-label="Nota de la versión" placeholder="¿Qué cambiaste? Por ejemplo: corregí el presupuesto" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <button className="btn btn-primary" disabled={busy || !note.trim() || (!!target.root && !target.files.length)}>
            Guardar versión
          </button>
        </form>
      ) : tab === "compartir" ? (
        <div className="space-y-3 p-3">
          {!data.status?.remoteUrl ? (
            <p className="text-muted">Esta carpeta todavía no está conectada a internet (no tiene remoto), así que no hay con quién compartir.</p>
          ) : (
            <>
              <p className="text-muted">
                {data.status.behind} por bajar · {data.status.ahead} por subir. Se comparte todo el proyecto, y solo las versiones ya guardadas.
              </p>
              <button className="btn btn-primary w-full" disabled={busy} onClick={() => share(git.sync)}>
                Sincronizar
              </button>
              <div className="flex gap-2">
                <button className="btn flex-1" disabled={busy} onClick={() => share(git.pull)}>
                  Bajar cambios
                </button>
                <button className="btn flex-1" disabled={busy} onClick={() => share(git.push)}>
                  Subir cambios
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {!data.list.length && <li className="empty">Todavía no hay versiones guardadas.</li>}
          {data.list.map((v) => (
            <li key={v.oid} className="border-b border-line px-3 py-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={v.summary}>
                    {v.summary}
                  </p>
                  <p className="text-muted">
                    {when(v.time)} · {v.author}
                  </p>
                </div>
                {v.file ? (
                  v.file.status !== "deleted" && (
                    <button className="btn" disabled={busy} onClick={() => restore(v.oid, v.file!.path)}>
                      Recuperar
                    </button>
                  )
                ) : (
                  <button className="btn" disabled={busy} aria-expanded={open?.oid === v.oid} onClick={() => (open?.oid === v.oid ? setOpen(null) : void showFiles(v.oid))}>
                    Ver archivos
                  </button>
                )}
              </div>
              {open?.oid === v.oid && (
                <ul className="mt-2 space-y-1">
                  {open.files.map((f) => (
                    <li key={f.path} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate" title={f.path}>
                        {f.path}
                      </span>
                      <button className="btn" disabled={busy} onClick={() => restore(v.oid, f.path)}>
                        Recuperar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
