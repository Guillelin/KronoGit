import { Archive, EyeOff, Minus, Plus, X } from "lucide-react";
import { useState } from "react";
import { desktop } from "../../container";
import type { FileChange, RepoStatus } from "../../domain/git";
import { FileRow } from "./FileRow";

const keyOf = (f: FileChange) => `${f.staged}${f.path}`;
const nameOf = (f: FileChange) => f.path.slice(f.path.lastIndexOf("/") + 1);

interface Props {
  status: RepoStatus;
  busy: boolean;
  selected: FileChange | null;
  onSelect(file: FileChange): void;
  onStage(files: FileChange[], staged: boolean): void;
  onStash(files: FileChange[]): void;
  /** Solo archivos nuevos: los que ya están en Git no dejan de seguirse por ignorarlos. */
  onIgnore(files: FileChange[], byName: boolean): void;
  /** Resuelve a `true` si el commit se creó. */
  onCommit(message: string): Promise<boolean>;
}

export function CommitBox({ status, busy, selected, onSelect, onStage, onStash, onIgnore, onCommit }: Props) {
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const staged = status.files.filter((f) => f.staged);
  const files = [...staged, ...status.files.filter((f) => !f.staged)];
  // Lo elegido que sigue en la lista tras recargar.
  const chosen = files.filter((f) => picked.has(keyOf(f)));

  /** Clic, Cmd/Ctrl+clic y Mayús+clic, como en Finder. */
  function pick(e: React.MouseEvent, f: FileChange) {
    const key = keyOf(f);
    if (e.shiftKey && anchor) {
      const [a, b] = [files.findIndex((x) => keyOf(x) === anchor), files.indexOf(f)].sort((x, y) => x - y);
      if (a >= 0) return setPicked(new Set(files.slice(a, b + 1).map(keyOf)));
    }
    setAnchor(key);
    if (e.metaKey || e.ctrlKey) {
      const next = new Set(chosen.map(keyOf));
      if (!next.delete(key)) next.add(key);
      return setPicked(next);
    }
    setPicked(new Set([key]));
    onSelect(f);
  }

  /** Acciones sobre `targets`; las que no aplican a ninguno se desactivan. */
  function actions(targets: FileChange[]) {
    const out = targets.filter((f) => !f.staged);
    const into = targets.filter((f) => f.staged);
    const fresh = targets.filter((f) => f.status === "untracked");
    const done = (fn: () => void) => () => {
      fn();
      setPicked(new Set());
    };
    return {
      include: { count: out.length, run: done(() => onStage(out, true)) },
      exclude: { count: into.length, run: done(() => onStage(into, false)) },
      stash: { count: targets.length, run: done(() => onStash(targets)) },
      ignore: { count: fresh.length, run: done(() => onIgnore(fresh, false)) },
      ignoreName: { count: fresh.length, run: done(() => onIgnore(fresh, true)) },
    };
  }

  function menu(e: React.MouseEvent, f: FileChange) {
    e.preventDefault();
    // Como en Finder: sobre la selección si el archivo es parte de ella; si no, solo sobre él.
    const targets = picked.has(keyOf(f)) && chosen.length ? chosen : [f];
    if (targets.length === 1) {
      setPicked(new Set([keyOf(f)]));
      setAnchor(keyOf(f));
    }
    const a = actions(targets);
    const n = (count: number) => (targets.length > 1 ? ` (${count})` : "");
    const names = [...new Set(targets.filter((t) => t.status === "untracked").map(nameOf))];
    desktop.menu([
      { text: `Incluir en el commit${n(a.include.count)}`, enabled: !busy && a.include.count > 0, action: a.include.run },
      { text: `Sacar del commit${n(a.exclude.count)}`, enabled: !busy && a.exclude.count > 0, action: a.exclude.run },
      null,
      { text: `Guardar en stash${n(a.stash.count)}`, enabled: !busy, action: a.stash.run },
      null,
      { text: `Ignorar siempre${n(a.ignore.count)}`, enabled: !busy && a.ignore.count > 0, action: a.ignore.run },
      {
        text: names.length === 1 ? `Ignorar todos los «${names[0]}»` : "Ignorar por nombre en cualquier carpeta",
        enabled: !busy && a.ignoreName.count > 0,
        action: a.ignoreName.run,
      },
      ...(targets.length === 1 ? [null, desktop.revealItem(status.path, f.path)] : []),
    ]);
  }

  const bar = actions(chosen);
  // Concluir un merge puede no dejar diferencias que preparar.
  const ready = !busy && !!message.trim() && (staged.length > 0 || status.inProgress);

  async function submit() {
    if (ready && (await onCommit(message))) setMessage("");
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Cambios">
      <label className="flex items-center gap-2 px-3 py-2 text-[12px] font-medium text-muted">
        <input
          type="checkbox"
          className="accent-accent"
          disabled={busy || !files.length}
          checked={files.length > 0 && staged.length === files.length}
          ref={(el) => {
            if (el) el.indeterminate = staged.length > 0 && staged.length < files.length;
          }}
          onChange={(e) => onStage(files.filter((f) => f.staged !== e.target.checked), e.target.checked)}
        />
        {files.length ? `${staged.length} de ${files.length} cambios incluidos` : "Sin cambios locales"}
      </label>
      {chosen.length > 0 && (
        <div className="slide-in flex flex-wrap items-center gap-1 border-y border-line bg-raised/40 px-2 py-1.5 text-[12px]" role="toolbar" aria-label="Acciones sobre los archivos elegidos">
          <span className="mr-auto px-1 text-muted">
            {chosen.length === 1 ? nameOf(chosen[0]) : `${chosen.length} archivos`}
          </span>
          {bar.include.count > 0 && (
            <button className="btn" disabled={busy} title="Incluir en el commit" onClick={bar.include.run}>
              <Plus size={13} /> Incluir
            </button>
          )}
          {bar.exclude.count > 0 && (
            <button className="btn" disabled={busy} title="Sacar del commit (los cambios se quedan)" onClick={bar.exclude.run}>
              <Minus size={13} /> Sacar
            </button>
          )}
          <button className="btn" disabled={busy} title="Apartar estos cambios en un stash; se recuperan desde Stashes" onClick={bar.stash.run}>
            <Archive size={13} /> Stash
          </button>
          {bar.ignore.count > 0 && (
            <button className="btn" disabled={busy} title="Añadir al .gitignore para que Git deje de mostrarlos" onClick={bar.ignore.run}>
              <EyeOff size={13} /> Ignorar
            </button>
          )}
          <button className="icon-btn" aria-label="Quitar selección" title="Quitar selección (Esc)" onClick={() => setPicked(new Set())}>
            <X size={13} />
          </button>
        </div>
      )}
      <ul
        className="min-h-0 flex-1 overflow-y-auto outline-none"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") setPicked(new Set());
          if (e.key === "a" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            setPicked(new Set(files.map(keyOf)));
          }
        }}
      >
        {files.map((f) => (
          <li key={keyOf(f)} className={`flex items-center pl-3 ${chosen.length > 1 && picked.has(keyOf(f)) ? "bg-accent/15" : ""}`}>
            <input
              type="checkbox"
              className="shrink-0 accent-accent"
              aria-label={`Incluir ${f.path}`}
              disabled={busy}
              checked={f.staged}
              onChange={() => onStage([f], !f.staged)}
            />
            <FileRow
              file={f}
              current={f === selected}
              onClick={(e) => pick(e, f)}
              onContextMenu={(e) => menu(e, f)}
            />
          </li>
        ))}
      </ul>
      <form
        className="shrink-0 space-y-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <textarea
          className="field block resize-none"
          rows={3}
          aria-label="Mensaje del commit"
          placeholder="Mensaje del commit (Ctrl+Enter para guardar)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
          }}
        />
        <button className="btn btn-primary w-full" disabled={!ready}>
          <span className="truncate">Commit en {status.branch ?? "HEAD"}</span>
        </button>
      </form>
    </section>
  );
}
