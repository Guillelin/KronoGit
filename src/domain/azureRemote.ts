/** Extrae `org/proyecto/repo` (tal cual, con su codificación de URL) de un remoto de Azure DevOps. */
export function parseAzureRemote(url: string): [org: string, project: string, repo: string] | null {
  const ssh = url.match(/(?:ssh\.dev\.azure\.com|vs-ssh\.visualstudio\.com)(?::22)?[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)\/?$/i);
  if (ssh) return [ssh[1], ssh[2], ssh[3]];
  const https =
    url.match(/^https:\/\/(?:[^@/]+@)?dev\.azure\.com\/([^/]+)\/(?:([^/]+)\/)?_git\/([^/]+?)\/?$/i) ??
    url.match(/^https:\/\/(?:[^@/]+@)?([^./]+)\.visualstudio\.com\/(?:DefaultCollection\/)?(?:([^/]+)\/)?_git\/([^/]+?)\/?$/i);
  // Sin proyecto en la URL, el repositorio se llama igual que el proyecto.
  return https && [https[1], https[2] ?? https[3], https[3]];
}
