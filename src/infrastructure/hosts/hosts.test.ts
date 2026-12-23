import { expect, test } from "vitest";
import { parseAzureRemote } from "../../domain/azureRemote";
import { statusBySha, type PipelineRun, type RunStatus } from "../../domain/hosting";
import { providerFor } from ".";

async function requestedUrl(remote: string) {
  const urls: string[] = [];
  const provider = providerFor(remote, async (url) => {
    urls.push(url);
    return '{"workflow_runs":[],"value":[]}';
  });
  await provider?.listRuns();
  return urls[0];
}

test("reconoce los remotos de GitHub", async () => {
  for (const remote of [
    "https://github.com/ana/mi.repo.git",
    "https://ana@github.com/ana/mi.repo",
    "git@github.com:ana/mi.repo.git",
    "ssh://git@github.com/ana/mi.repo.git",
  ])
    expect(await requestedUrl(remote)).toMatch(/^https:\/\/api\.github\.com\/repos\/ana\/mi\.repo\/actions/);
});

test("reconoce los remotos de Azure DevOps", () => {
  const expected = ["org", "Mi%20Proyecto", "repo"];
  for (const remote of [
    "https://dev.azure.com/org/Mi%20Proyecto/_git/repo",
    "https://org@dev.azure.com/org/Mi%20Proyecto/_git/repo",
    "https://org.visualstudio.com/DefaultCollection/Mi%20Proyecto/_git/repo",
    "git@ssh.dev.azure.com:v3/org/Mi%20Proyecto/repo",
    "org@vs-ssh.visualstudio.com:v3/org/Mi%20Proyecto/repo",
  ])
    expect(parseAzureRemote(remote)).toEqual(expected);
  expect(parseAzureRemote("https://dev.azure.com/org/_git/repo")).toEqual(["org", "repo", "repo"]);
  expect(parseAzureRemote("https://org.visualstudio.com/DefaultCollection/_git/repo")).toEqual(["org", "repo", "repo"]);
});

test("los demás hosts no tienen proveedor", () => {
  for (const remote of ["https://gitlab.com/a/b.git", "https://evil.com/github.com/a/b", "C:/repos/b.git"])
    expect(providerFor(remote, async () => "")).toBeNull();
});

test("el estado de un commit ignora las ejecuciones reemplazadas", () => {
  const run = (sha: string, name: string, status: RunStatus) => ({ sha, name, status }) as PipelineRun;
  const result = statusBySha([
    run("a", "build", "success"),
    run("a", "lint", "neutral"),
    run("a", "build", "failure"),
    run("b", "build", "success"),
    run("b", "lint", "failure"),
  ]);
  expect(Object.fromEntries(result)).toEqual({ a: "success", b: "failure" });
});
