import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { statusBySha, type IGitHostProvider, type PipelineRun } from "../domain/hosting";

const RUNNING_POLL_MS = 30_000;

/** Ejecuciones de CI/CD del host; se refrescan solas mientras haya alguna en curso. */
export function usePipelines(provider: IGitHostProvider | null) {
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [error, setError] = useState("");
  const current = useRef(provider);
  current.current = provider;

  const reload = useCallback(async () => {
    if (!provider) return;
    try {
      const list = await provider.listRuns();
      if (current.current !== provider) return;
      setRuns(list);
      setError("");
    } catch (e) {
      if (current.current === provider) setError(String(e));
    }
  }, [provider]);

  useEffect(() => {
    setRuns([]);
    setError("");
    void reload();
  }, [reload]);
  useEffect(() => {
    if (!runs.some((r) => r.status === "running")) return;
    const timer = setTimeout(reload, RUNNING_POLL_MS);
    return () => clearTimeout(timer);
  }, [runs, reload]);

  return { runs, error, reload, statuses: useMemo(() => statusBySha(runs), [runs]) };
}
