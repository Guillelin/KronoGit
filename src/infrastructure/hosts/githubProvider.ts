import type { HostGet, IGitHostProvider, RunStatus } from "../../domain/hosting";

interface Item {
  status: string;
  conclusion: string | null;
}

export function githubStatus({ status, conclusion }: Item): RunStatus {
  if (status !== "completed") return "running";
  if (conclusion === "success") return "success";
  if (["failure", "timed_out", "startup_failure"].includes(conclusion ?? "")) return "failure";
  return "neutral";
}

export function githubProvider(remoteUrl: string, get: HostGet): IGitHostProvider | null {
  const match = remoteUrl.match(
    /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i,
  );
  if (!match) return null;
  const api = `https://api.github.com/repos/${match[1]}/${match[2]}`;
  const json = async (path: string) => JSON.parse(await get(api + path, "application/vnd.github+json"));

  return {
    name: "GitHub Actions",
    async listRuns() {
      const { workflow_runs } = await json("/actions/runs?per_page=100");
      return workflow_runs.map((r: any) => ({
        id: String(r.id),
        name: r.name ?? "Workflow",
        title: r.display_title,
        sha: r.head_sha,
        branch: r.head_branch ?? "",
        status: githubStatus(r),
        createdAt: r.created_at,
      }));
    },
    async listJobs(runId) {
      const { jobs } = await json(`/actions/runs/${runId}/jobs?per_page=100`);
      return jobs.map((j: any) => ({
        id: String(j.id),
        name: j.name,
        status: githubStatus(j),
        steps: (j.steps ?? []).map((s: any) => ({ name: s.name, status: githubStatus(s) })),
        logId: j.status === "completed" ? String(j.id) : undefined,
      }));
    },
    getLog: (_runId, logId) => get(`${api}/actions/jobs/${logId}/logs`, "application/vnd.github+json"),
    async listPullRequests() {
      const pulls = await json("/pulls?state=open&per_page=50");
      return pulls.map((p: any) => ({
        id: p.number,
        title: p.title,
        author: p.user?.login ?? "",
        source: p.head.ref,
        target: p.base.ref,
      }));
    },
  };
}
