import { parseAzureRemote } from "../../domain/azureRemote";
import type { HostGet, IGitHostProvider, RunStatus } from "../../domain/hosting";

export function azureStatus(state: string, result: string | null | undefined): RunStatus {
  if (state !== "completed") return "running";
  if (result === "succeeded") return "success";
  if (result === "failed") return "failure";
  return "neutral";
}

/** Repositorios de una organización a los que da acceso su credencial. */
export async function azureRepos(org: string, get: HostGet) {
  const { value } = JSON.parse(await get(`https://dev.azure.com/${org}/_apis/git/repositories?api-version=7.1`));
  return (value as { name: string; remoteUrl: string; project: { name: string } }[])
    .map((r) => ({ project: r.project.name, name: r.name, url: r.remoteUrl }))
    .sort((a, b) => a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
}

export function azureDevOpsProvider(remoteUrl: string, get: HostGet): IGitHostProvider | null {
  const parsed = parseAzureRemote(remoteUrl);
  if (!parsed) return null;
  const [org, project, repo] = parsed;
  const api = `https://dev.azure.com/${org}/${project}/_apis`;
  const json = async (path: string) =>
    JSON.parse(await get(`${api}${path}${path.includes("?") ? "&" : "?"}api-version=7.1`));
  const short = (ref: string) => ref.replace(/^refs\/heads\//, "");

  return {
    name: "Azure Pipelines",
    async listRuns() {
      const { id } = await json(`/git/repositories/${repo}`);
      const { value } = await json(`/build/builds?repositoryId=${id}&repositoryType=TfsGit&queryOrder=queueTimeDescending&$top=100`);
      return value.map((b: any) => ({
        id: String(b.id),
        name: b.definition.name,
        title: b.triggerInfo?.["ci.message"] ?? `#${b.buildNumber}`,
        sha: b.sourceVersion ?? "",
        branch: short(b.sourceBranch ?? ""),
        status: azureStatus(b.status, b.result),
        createdAt: b.queueTime,
      }));
    },
    async listJobs(runId) {
      // La línea de tiempo está vacía hasta que el build arranca.
      const records: any[] = (await json(`/build/builds/${runId}/timeline`))?.records ?? [];
      records.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return records
        .filter((r) => r.type === "Job")
        .map((j) => ({
          id: j.id,
          name: j.name,
          status: azureStatus(j.state, j.result),
          steps: records
            .filter((r) => r.type === "Task" && r.parentId === j.id)
            .map((s) => ({ name: s.name, status: azureStatus(s.state, s.result) })),
          logId: j.log ? String(j.log.id) : undefined,
        }));
    },
    getLog: (runId, logId) => get(`${api}/build/builds/${runId}/logs/${logId}?api-version=7.1`, "text/plain"),
    async listPullRequests() {
      const { value } = await json(`/git/repositories/${repo}/pullrequests?searchCriteria.status=active`);
      return value.map((p: any) => ({
        id: p.pullRequestId,
        title: p.title,
        author: p.createdBy?.displayName ?? "",
        source: short(p.sourceRefName),
        target: short(p.targetRefName),
      }));
    },
  };
}
