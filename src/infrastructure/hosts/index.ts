import { azureDevOpsProvider } from "./azureDevOpsProvider";
import { githubProvider } from "./githubProvider";
import type { HostGet, IGitHostProvider } from "../../domain/hosting";

// Para sumar un host (GitLab, Bitbucket...): añade su fábrica aquí y su API a `credential_urls` en host_client.rs.
const factories = [githubProvider, azureDevOpsProvider];

export function providerFor(remoteUrl: string, get: HostGet): IGitHostProvider | null {
  for (const create of factories) {
    const provider = create(remoteUrl, get);
    if (provider) return provider;
  }
  return null;
}
