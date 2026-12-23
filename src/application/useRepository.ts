import { useCallback, useEffect, useRef, useState } from "react";
import type { Graph, Refs, RepoStatus } from "../domain/git";
import type { GitGateway, Warning } from "./ports";

const PAGE = 500;
const CELEBRATION_MS = 2_500;

interface Snapshot {
  source: string;
  status: RepoStatus;
  refs: Refs;
  graph: Graph;
}

export type RepoAction = (path: string) => Promise<Warning | void>;

/** Estado del repositorio abierto y ejecución de acciones sobre él, una a la vez. */
export function useRepository(git: GitGateway, active: string | null) {
  const [page, setPage] = useState({ source: active, limit: PAGE });
  const [loaded, setLoaded] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [happy, setHappy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const limit = page.source === active ? page.limit : PAGE;

  // Descarta respuestas de una recarga anterior o de otro repositorio.
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    if (!active) return;
    try {
      const [status, refs, graph] = await Promise.all([git.status(active), git.refs(active), git.graph(active, limit)]);
      if (id === request.current) setLoaded({ source: active, status, refs, graph });
    } catch (e) {
      if (id !== request.current) return;
      setLoaded(null);
      setNotice({ text: String(e), error: true });
    }
  }, [git, active, limit]);

  // shortcut: se recarga al enfocar la ventana y tras cada acción; usar un watcher de archivos si
  // hace falta ver cambios externos con la ventana ya enfocada.
  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [happy]);

  /** Ejecuta una acción, muestra su aviso o error y recarga. Resuelve a `false` si falló. */
  async function run(label: string, action: RepoAction, celebrate = true) {
    if (!active || busy) return false;
    setBusy(label);
    setHappy(false);
    setNotice(null);
    let ok = true;
    try {
      const warning = await action(active);
      if (warning) setNotice({ text: warning, error: false });
      else setHappy(celebrate);
    } catch (e) {
      ok = false;
      setNotice({ text: String(e), error: true });
    }
    await refresh();
    setBusy(null);
    return ok;
  }

  return {
    snapshot: loaded?.source === active ? loaded : null,
    busy,
    happy,
    notice,
    setNotice,
    run,
    loadMore: () => setPage({ source: active, limit: limit + PAGE }),
  };
}
