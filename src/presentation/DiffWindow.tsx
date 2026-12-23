import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { git } from "../container";
import type { FileTarget } from "../domain/git";
import { FileInspector } from "./components/FileInspector";
import { useTheme } from "./useTheme";

/** Ventana independiente con un solo archivo. */
export default function DiffWindow({ initial }: { initial: FileTarget }) {
  useTheme();
  const [trail, setTrail] = useState<FileTarget[]>([initial]);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const target = trail[trail.length - 1];

  useEffect(() => {
    const onFocus = () => setVersion((v) => v + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  async function openCommit(oid: string, path: string) {
    if (oid === target.oid) return;
    try {
      const { files } = await git.commitDetail(target.path, oid);
      const file = files.find((f) => f.path === path);
      // Un merge puede no mostrar el archivo frente a su primer padre.
      if (!file) return setError("Ese commit es un merge y no cambia este archivo respecto a su rama principal.");
      setError("");
      setTrail((list) => [...list, { path: target.path, file, oid }]);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex h-full flex-col bg-panel">
      {trail.length > 1 && (
        <button className="row h-9 shrink-0 border-b border-line" onClick={() => setTrail((list) => list.slice(0, -1))}>
          <ArrowLeft size={14} /> Volver
          <span className="text-muted">
            Viendo el commit <span className="font-mono">{target.oid?.slice(0, 10)}</span>
          </span>
        </button>
      )}
      {error && (
        <p role="alert" className="shrink-0 bg-bad/15 px-3 py-2 select-text">
          {error}
        </p>
      )}
      {/* Un commit no cambia: solo el directorio de trabajo se vuelve a leer. */}
      <FileInspector key={`${trail.length}${target.oid}`} target={target} version={target.oid ?? version} onOpenCommit={openCommit} />
    </div>
  );
}
