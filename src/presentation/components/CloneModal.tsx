import { useState } from "react";
import { desktop, git } from "../../container";
import { Modal } from "./Modal";

export function CloneModal({ initialUrl = "", onClose, onCloned }: { initialUrl?: string; onClose(): void; onCloned(path: string): void }) {
  const [url, setUrl] = useState(initialUrl);
  const [parent, setParent] = useState("");
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState("");

  async function clone() {
    setCloning(true);
    setError("");
    try {
      onCloned(await git.clone(url, parent));
    } catch (e) {
      setError(String(e));
      setCloning(false);
    }
  }

  return (
    <Modal title="Clonar repositorio" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void clone();
        }}
      >
        <label className="block space-y-1">
          <span className="text-muted">URL (HTTPS o SSH)</span>
          <input className="field" autoFocus required value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <div className="space-y-1">
          <span className="text-muted">Carpeta de destino</span>
          <button
            type="button"
            className="btn w-full justify-start"
            onClick={async () => {
              const dir = await desktop.pickFolder();
              if (dir) setParent(dir);
            }}
          >
            <span className="truncate">{parent || "Elegir carpeta…"}</span>
          </button>
        </div>
        {error && (
          <p role="alert" className="max-h-40 overflow-auto break-words whitespace-pre-wrap text-bad select-text">
            {error}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={cloning || !url.trim() || !parent}>
          {cloning ? "Clonando…" : "Clonar"}
        </button>
      </form>
    </Modal>
  );
}
