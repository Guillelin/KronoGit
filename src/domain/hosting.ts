export type RunStatus = "success" | "failure" | "running" | "neutral";

export interface PipelineRun {
  id: string;
  /** Nombre del workflow o pipeline. */
  name: string;
  title: string;
  sha: string;
  branch: string;
  status: RunStatus;
  createdAt: string;
}

export interface PipelineJob {
  id: string;
  name: string;
  status: RunStatus;
  steps: { name: string; status: RunStatus }[];
  /** Ausente si el job aún no tiene log. */
  logId?: string;
}

export interface PullRequest {
  id: number;
  title: string;
  author: string;
  source: string;
  target: string;
}

/** Hace un GET autenticado y devuelve el cuerpo como texto. */
export type HostGet = (url: string, accept?: string) => Promise<string>;

export interface IGitHostProvider {
  readonly name: string;
  /** Ejecuciones recientes, de la más nueva a la más antigua. */
  listRuns(): Promise<PipelineRun[]>;
  listJobs(runId: string): Promise<PipelineJob[]>;
  getLog(runId: string, logId: string): Promise<string>;
  listPullRequests(): Promise<PullRequest[]>;
}

const severity: RunStatus[] = ["neutral", "success", "running", "failure"];

/** Estado de cada commit: el peor entre la última ejecución de cada workflow. */
export function statusBySha(runs: PipelineRun[]): Map<string, RunStatus> {
  const seen = new Set<string>();
  const result = new Map<string, RunStatus>();
  for (const run of runs) {
    const key = `${run.sha}\n${run.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const current = result.get(run.sha);
    if (!current || severity.indexOf(run.status) > severity.indexOf(current)) result.set(run.sha, run.status);
  }
  return result;
}
