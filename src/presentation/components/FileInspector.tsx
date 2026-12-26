import { ExternalLink, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLoad } from "../../application/useLoad";
import { desktop, git } from "../../container";
import { changedRange, toSplitRows } from "../../domain/diff";
import { isUncommitted, type DiffLine, type FileDiff, type FileTarget } from "../../domain/git";
import { DiffSettings, useDiffPrefs, type DiffPrefs } from "./DiffSettings";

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

const wrapText = (wrap: boolean) => (wrap ? "break-all whitespace-pre-wrap" : "whitespace-pre");

function Unified({ diff, wrap }: { diff: FileDiff; wrap: boolean }) {
  return (
    <table className={`${wrap ? "w-full" : "min-w-full"} border-collapse`}>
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
              <td className={`pr-4 ${wrapText(wrap)}`}>{l.text}</td>
            </tr>
          )),
        ])}
      </tbody>
    </table>
  );
}

/** Texto de la línea con el tramo cambiado respecto a su pareja más marcado. */
function Marked({ line, other }: { line: DiffLine; other: DiffLine | null }) {
  if (line.kind === " " || !other || other.kind === " ") return <>{line.text}</>;
  const [start, endA, endB] = line.kind === "-" ? changedRange(line.text, other.text) : changedRange(other.text, line.text);
  const end = line.kind === "-" ? endA : endB;
  if (start === end) return <>{line.text}</>;
  return (
    <>
      {line.text.slice(0, start)}
      <mark className={`rounded-sm text-inherit ${line.kind === "+" ? "bg-ok/35" : "bg-bad/35"}`}>{line.text.slice(start, end)}</mark>
      {line.text.slice(end)}
    </>
  );
}

function Side({ line, other, side, wrap }: { line: DiffLine | null; other: DiffLine | null; side: "old" | "new"; wrap: boolean }) {
  const color = line ? tone(line.kind) : "bg-raised/40";
  return (
    <>
      <td className={`${number} ${color} ${side === "new" ? "border-l border-line" : ""}`}>{line?.[side]}</td>
      <td className={`px-2 align-top ${wrapText(wrap)} ${color}`}>{line && <Marked line={line} other={other} />}</td>
    </>
  );
}

/** Qué versión hay a cada lado, según de dónde venga el diff. */
function sideLabels({ file, oid }: FileTarget, head?: string | null): [string, string] {
  if (oid && !isUncommitted(oid)) return ["Antes de este commit", `Commit ${oid.slice(0, 7)}`];
  const saved = head ? `En Git - ${head.slice(0, 7)}` : "En Git";
  return [saved, file.staged ? "Incluido en el commit" : "Tu archivo"];
}

function Split({ diff, labels, prefs }: { diff: FileDiff; labels: [string, string]; prefs: DiffPrefs }) {
  return (
    <table className={`${prefs.wrap ? "w-full table-fixed" : "min-w-full"} border-collapse`}>
      <colgroup>
        <col className="w-12" />
        <col />
        <col className="w-12" />
        <col />
      </colgroup>
      <thead className="sticky top-0 z-10 bg-panel font-sans text-[12px] text-muted">
        <tr className="border-b border-line">
          <th colSpan={2} className="px-3 py-1 text-left font-medium">
            <span className="text-bad">−</span> {labels[0]}
          </th>
          <th colSpan={2} className="border-l border-line px-3 py-1 text-left font-medium">
            <span className="text-ok">+</span> {labels[1]}
          </th>
        </tr>
      </thead>
      <tbody>
        {diff.hunks.map((h, i) => [
          <tr key={i} className="bg-raised/60 text-muted">
            <td colSpan={4} className="truncate px-3">
              {h.header}
            </td>
          </tr>,
          ...toSplitRows(h.lines).map(([before, after], j) => (
            <tr key={`${i}-${j}`}>
              <Side line={before} other={prefs.words ? after : null} side="old" wrap={prefs.wrap} />
              <Side line={after} other={prefs.words ? before : null} side="new" wrap={prefs.wrap} />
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

function DiffView({ target, version, prefs, head }: ViewProps & { prefs: DiffPrefs; head?: string | null }) {
  const [diff, error] = useLoad(() => git.diff(target), version);
  if (error) return <Message error>{error}</Message>;
  if (!diff) return null;
  if (diff.binary) return <Message>Archivo binario: no se puede mostrar línea por línea.</Message>;
  if (!diff.hunks.length) return <Message>Sin diferencias de contenido.</Message>;
  return (
    <div className={code}>
      {prefs.split ? <Split diff={diff} labels={sideLabels(target, head)} prefs={prefs} /> : <Unified diff={diff} wrap={prefs.wrap} />}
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
  /** Último commit, para nombrar la versión guardada en Git al comparar el directorio de trabajo. */
  head?: string | null;
}

/** Visor de un archivo: diferencias, autoría por línea e historial. */
export function FileInspector({ target, version, onOpenCommit, onPopOut, head }: Props) {
  const [view, setView] = useState<View>("diff");
  const [prefs, setPrefs] = useDiffPrefs();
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
          {view === "diff" && <DiffSettings prefs={prefs} onChange={setPrefs} />}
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
        <DiffView {...props} prefs={prefs} head={head} />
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
