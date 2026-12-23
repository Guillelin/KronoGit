import { useState } from "react";
import type { FileChange, RepoStatus } from "../../domain/git";
import { FileRow } from "./FileRow";

interface Props {
  status: RepoStatus;
  busy: boolean;
  selected: FileChange | null;
  onSelect(file: FileChange): void;
  onStage(files: FileChange[], staged: boolean): void;
  /** Resuelve a `true` si el commit se creó. */
  onCommit(message: string): Promise<boolean>;
}

export function CommitBox({ status, busy, selected, onSelect, onStage, onCommit }: Props) {
  const [message, setMessage] = useState("");
  const staged = status.files.filter((f) => f.staged);
  const files = [...staged, ...status.files.filter((f) => !f.staged)];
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
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {files.map((f) => (
          <li key={`${f.staged}${f.path}`} className="flex items-center pl-3">
            <input
              type="checkbox"
              className="shrink-0 accent-accent"
              aria-label={`Incluir ${f.path}`}
              disabled={busy}
              checked={f.staged}
              onChange={() => onStage([f], !f.staged)}
            />
            <FileRow file={f} current={f === selected} onClick={() => onSelect(f)} />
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
