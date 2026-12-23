import { Columns2, ExternalLink, Maximize2, Minimize2, Rows3 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLoad } from "../../application/useLoad";
import { useStored } from "../../application/useStored";
import { desktop, git } from "../../container";
import { toSplitRows } from "../../domain/diff";
import { isUncommitted, type DiffLine, type FileDiff, type FileTarget } from "../../domain/git";

type View = "diff" | "blame" | "history";
const views: Record<View, string> = { diff: "Diferencias", blame: "Autoría", history: "Historial" };

const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const units = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;
function ago(time: number) {
  const seconds = time - Date.now() / 1000;
  const [unit, size] = units.find(([, s]) => Math.abs(seconds) >= s) ?? units[5];
  return relative.format(Math.trunc(seconds / size), unit);
}

function Message({ error, children }: { error?: boolean; children: ReactNode }) {
  return <p className={`empty break-words whitespace-pre-wrap ${error ? "text-bad" : ""}`}>{children}</p>;
}

const tone = (kind?: string) => (kind === "+" ? "bg-ok/10" : kind === "-" ? "bg-bad/10" : "");
const code = "min-h-0 flex-1 overflow-auto font-mono text-[12px] leading-5 select-text";
const number = "w-10 px-2 text-right align-top text-muted select-none";

function Unified({ diff }: { diff: FileDiff }) {
  return (
    <table className="min-w-full border-collapse">
      <tbody>
        {diff.hunks.map((h, i) => [
          <tr key={i} className="bg-raised/60 text-muted">
            <td colSpan={4} className="px-3 whitespace-pre">
              {h.header}
            </td>
          </tr>,
          ...h.lines.map((l, j) => (
            <tr key={`${i}-${j}`} className={tone(l.kind)}>
              <td className={number}>{l.old}</td>
              <td className={number}>{l.new}</td>
              <td className={`w-4 text-center select-none ${l.kind === "+" ? "text-ok" : "text-bad"}`}>{l.kind}</td>
              <td className="pr-4 whitespace-pre">{l.text}</td>
            </tr>
          )),
        ])}
      </tbody>
    </table>
  );
}

function Side({ line, side }: { line: DiffLine | null; side: "old" | "new" }) {
  const color = line ? tone(line.kind) : "bg-raised/40";
  return (
    <>
      <td className={`${number} ${color} ${side === "new" ? "border-l border-line" : ""}`}>{line?.[side]}</td>
      <td className={`px-2 align-top break-all whitespace-pre-wrap ${color}`}>{line?.text}</td>
    </>
  );
}

function Split({ diff }: { diff: FileDiff }) {
  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col className="w-12" />
        <col />
        <col className="w-12" />
        <col />
      </colgroup>
      <tbody>
        {diff.hunks.map((h, i) => [
          <tr key={i} className="bg-raised/60 text-muted">
            <td colSpan={4} className="truncate px-3">
              {h.header}
            </td>
          </tr>,
          ...toSplitRows(h.lines).map(([before, after], j) => (
            <tr key={`${i}-${j}`}>
              <Side line={before} side="old" />
              <Side line={after} side="new" />
            </tr>
          )),
        ])}
      </tbody>
    </table>
  );
}

interface ViewProps {
  target: FileTarget;
  /** Cambia para volver a leer del disco. */
  version: unknown;
  onOpenCommit(oid: string, path: string): void;
}

function DiffView({ target, version, split }: ViewProps & { split: boolean }) {
  const [diff, error] = useLoad(() => git.diff(target), version);
  if (error) return <Message error>{error}</Message>;
  if (!diff) return null;
  if (diff.binary) return <Message>Archivo binario: no se puede mostrar línea por línea.</Message>;
  if (!diff.hunks.length) return <Message>Sin diferencias de contenido.</Message>;
  return (
    <div className={code}>
      {split ? <Split diff={diff} /> : <Unified diff={diff} />}
      {diff.truncated && <Message>Diff recortado a las primeras 5000 líneas.</Message>}
    </div>
  );
}

function BlameView({ target, version, onOpenCommit }: ViewProps) {
  const [blame, error] = useLoad(() => git.blame(target), version);
  // Cuanto más reciente el commit, más intensa su marca.
  const age = useMemo(() => {
    const times = [...new Set(Object.values(blame?.commits ?? {}).map((c) => c.time))].sort((a, b) => a - b);
    return new Map(times.map((t, i) => [t, 0.15 + (0.85 * (i + 1)) / times.length]));
  }, [blame]);
  if (error) return <Message error>{error}</Message>;
  if (!blame) return <Message>Cargando…</Message>;
  if (!blame.lines.length) return <Message>El archivo está vacío.</Message>;
  return (
    <div className={code}>
      <table className="min-w-full border-collapse">
        <tbody>
          {blame.lines.map(({ oid, text }, i) => {
            const commit = blame.commits[oid];
            const first = blame.lines[i - 1]?.oid !== oid;
            const local = isUncommitted(oid);
            return (
              <tr key={i} className={first && i ? "border-t border-line" : ""}>
                <td className="w-1 p-0">
                  <div className="h-5 w-1 bg-accent" style={{ opacity: age.get(commit.time) }} />
                </td>
                <td className="w-56 max-w-56 px-2 font-sans">
                  {first &&
                    (local ? (
                      <span className="text-warn">Sin confirmar</span>
                    ) : (
                      <button
                        className="flex w-full gap-2 text-left text-muted hover:text-accent"
                        title={`${commit.summary}\n${commit.author} · ${new Date(commit.time * 1000).toLocaleString("es")}\n${oid.slice(0, 10)}\n\nClic para ver este commit`}
                        onClick={() => onOpenCommit(oid, commit.path)}
                      >
                        <span className="truncate">{commit.author}</span>
                        <span className="ml-auto shrink-0">{ago(commit.time)}</span>
                      </button>
                    ))}
                </td>
                <td className={number}>{i + 1}</td>
                <td className="pr-4 whitespace-pre">{text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {blame.truncated && <Message>Autoría recortada a las primeras 5000 líneas.</Message>}
    </div>
  );
}

function HistoryView({ target, version, onOpenCommit }: ViewProps) {
  const [commits, error] = useLoad(() => git.fileHistory(target), version);
  if (error) return <Message error>{error}</Message>;
  if (!commits) return <Message>Cargando…</Message>;
  if (!commits.length) return <Message>Este archivo aún no tiene commits.</Message>;
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto">
      {commits.map((c) => (
        <li key={c.oid}>
          <button className="row border-b border-line py-2" aria-current={c.oid === target.oid} onClick={() => onOpenCommit(c.oid, c.file.path)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{c.summary}</span>
              <span className="block truncate text-[12px] text-muted">
                {c.author} · {ago(c.time)}
                {c.file.oldPath && ` · renombrado desde ${c.file.oldPath}`}
              </span>
            </span>
            <span className="font-mono text-[12px] text-muted">{c.oid.slice(0, 7)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Props extends ViewProps {
  /** Sin él, no se ofrece abrir otra ventana. */
  onPopOut?(target: FileTarget): void;
}

/** Visor de un archivo: diferencias, autoría por línea e historial. */
export function FileInspector({ target, version, onOpenCommit, onPopOut }: Props) {
  const [view, setView] = useState<View>("diff");
  // El panel y la ventana recuerdan su preferencia por separado: el espacio es muy distinto.
  const [split, setSplit] = useStored(onPopOut ? "splitPanel" : "splitWindow", !onPopOut);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    window.addEventListener("keydown", onKey);
    // Expandido parece una ventana aparte: su X debe volver a la aplicación, no cerrarla.
    const restoreClose = desktop.interceptClose(() => setExpanded(false));
    return () => {
      window.removeEventListener("keydown", onKey);
      restoreClose();
    };
  }, [expanded]);
  const { file, oid } = target;
  const isNew = !oid && (file.status === "untracked" || file.status === "added");
  const props = { target, version, onOpenCommit };

  return (
    <section className={`flex min-h-0 flex-1 flex-col ${expanded ? "expanded fixed inset-0 z-20 bg-panel" : ""}`} aria-label={file.path}>
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-2 py-1.5">
        <span className="min-w-0 flex-1 basis-40 truncate px-1" title={file.path}>
          {file.path} {!oid && <span className="text-muted">{file.staged ? "(incluido en el commit)" : "(no incluido)"}</span>}
        </span>
        <span className="flex items-center gap-1">
          {(Object.keys(views) as View[]).map((v) => (
            <button key={v} aria-pressed={view === v} className="rounded px-2 py-1 text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink" onClick={() => setView(v)}>
              {views[v]}
            </button>
          ))}
          <button className="icon-btn" disabled={view !== "diff"} aria-label={split ? "Ver en una columna" : "Ver lado a lado"} title={split ? "Ver en una columna" : "Ver lado a lado"} onClick={() => setSplit(!split)}>
            {split ? <Rows3 size={14} /> : <Columns2 size={14} />}
          </button>
          {onPopOut &&
            (expanded ? (
              <>
                <button className="icon-btn" aria-label="Abrir en otra ventana" title="Abrir en otra ventana" onClick={() => onPopOut(target)}>
                  <ExternalLink size={14} />
                </button>
                <button className="btn" onClick={() => setExpanded(false)}>
                  <Minimize2 size={14} /> Reducir <span className="text-muted">Esc</span>
                </button>
              </>
            ) : (
              <button className="btn" title="Ver en grande" onClick={() => setExpanded(true)}>
                <Maximize2 size={14} /> Expandir
              </button>
            ))}
        </span>
      </header>
      {view === "diff" ? (
        <DiffView {...props} split={split} />
      ) : isNew ? (
        <Message>Archivo nuevo: tendrá autoría e historial después del primer commit.</Message>
      ) : view === "history" ? (
        <HistoryView {...props} />
      ) : file.status === "deleted" ? (
        <Message>El archivo ya no existe aquí. Mira su historial para ver versiones anteriores.</Message>
      ) : (
        <BlameView {...props} />
      )}
    </section>
  );
}
