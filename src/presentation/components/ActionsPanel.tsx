import { ArrowLeft, GitPullRequest, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useLoad } from "../../application/useLoad";
import type { IGitHostProvider, PipelineJob, PipelineRun, PullRequest } from "../../domain/hosting";
import { StatusIcon } from "./StatusIcon";

interface Props {
  provider: IGitHostProvider | null;
  runs: PipelineRun[];
  error: string;
  /** Commit seleccionado: filtra sus ejecuciones. */
  oid: string | null;
  onReload(): void;
}

function Loading({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="empty text-bad">
      {error}
    </p>
  ) : (
    <p className="empty">Cargando…</p>
  );
}

function Log({ provider, run, job }: { provider: IGitHostProvider; run: PipelineRun; job: PipelineJob }) {
  const [log, error] = useLoad(() => provider.getLog(run.id, job.logId!), job.id);
  if (log === null) return <Loading error={error} />;
  return (
    <pre className="min-h-0 flex-1 overflow-auto border-t border-line bg-bg p-3 font-mono text-[12px] leading-5 select-text">
      {/* Quita los códigos de color ANSI. */}
      {log.replace(/\x1b\[[\d;]*m/g, "")}
    </pre>
  );
}

function RunView({ provider, run, onBack }: { provider: IGitHostProvider; run: PipelineRun; onBack(): void }) {
  // Al cambiar el estado de la ejecución, sus jobs también cambiaron.
  const [jobs, error] = useLoad(() => provider.listJobs(run.id), run);
  const [logJob, setLogJob] = useState<PipelineJob | null>(null);
  return (
    <>
      <button className="row h-9 shrink-0 border-b border-line" onClick={logJob ? () => setLogJob(null) : onBack}>
        <ArrowLeft size={14} className="shrink-0" />
        <span className="truncate">{logJob ? logJob.name : `${run.name}: ${run.title}`}</span>
      </button>
      {logJob ? (
        <Log provider={provider} run={run} job={logJob} />
      ) : !jobs ? (
        <Loading error={error} />
      ) : (
        <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {!jobs.length && <li className="text-muted">Esta ejecución aún no tiene jobs.</li>}
          {jobs.map((j) => (
            <li key={j.id}>
              <div className="flex items-center gap-2 font-medium">
                <StatusIcon status={j.status} />
                <span className="truncate">{j.name}</span>
                {j.logId && (
                  <button className="btn ml-auto" onClick={() => setLogJob(j)}>
                    Ver log
                  </button>
                )}
              </div>
              <ul className="mt-1 ml-[7px] space-y-1 border-l border-line pl-4 text-muted">
                {j.steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <StatusIcon status={s.status} />
                    <span className="truncate">{s.name}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function PullRequests({ provider }: { provider: IGitHostProvider }) {
  const [pulls, error] = useLoad<PullRequest[]>(() => provider.listPullRequests(), provider);
  if (!pulls) return <Loading error={error} />;
  if (!pulls.length) return <p className="empty">No hay pull requests abiertos.</p>;
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto">
      {pulls.map((p) => (
        <li key={p.id} className="flex gap-2 border-b border-line px-3 py-2 select-text">
          <GitPullRequest size={14} className="mt-0.5 shrink-0 text-ok" />
          <div className="min-w-0">
            <p className="truncate" title={p.title}>
              {p.title} <span className="text-muted">#{p.id}</span>
            </p>
            <p className="truncate text-[12px] text-muted">
              {p.author} · {p.source} → {p.target}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ActionsPanel({ provider, runs, error, oid, onReload }: Props) {
  const [view, setView] = useState<"runs" | "pulls">("runs");
  const [runId, setRunId] = useState<string | null>(null);
  const run = runs.find((r) => r.id === runId);

  if (!provider) return <p className="empty">Los pipelines están disponibles en repositorios de GitHub y Azure DevOps.</p>;
  if (run) return <RunView key={run.id} provider={provider} run={run} onBack={() => setRunId(null)} />;

  const shown = oid ? runs.filter((r) => r.sha === oid) : runs;
  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 py-1.5">
        {(["runs", "pulls"] as const).map((v) => (
          <button key={v} aria-pressed={view === v} className="rounded px-2 py-1 text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink" onClick={() => setView(v)}>
            {v === "runs" ? provider.name : "Pull requests"}
          </button>
        ))}
        <button className="icon-btn ml-auto" aria-label="Actualizar ejecuciones" title="Actualizar" onClick={onReload}>
          <RefreshCw size={13} />
        </button>
      </div>
      {view === "pulls" ? (
        <PullRequests provider={provider} />
      ) : error ? (
        <Loading error={error} />
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {!shown.length && <li className="empty">{oid ? "Este commit no tiene ejecuciones recientes." : "Sin ejecuciones."}</li>}
          {shown.map((r) => (
            <li key={r.id}>
              <button className="row border-b border-line py-2" onClick={() => setRunId(r.id)}>
                <StatusIcon status={r.status} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.title}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {r.name} · {r.branch} · {new Date(r.createdAt).toLocaleString("es")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
