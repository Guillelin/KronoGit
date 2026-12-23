// Raíz de composición: el único lugar que une la interfaz con la infraestructura.
import { azureRepos as listAzureRepos } from "./infrastructure/hosts/azureDevOpsProvider";
import { hostGet } from "./infrastructure/tauri";

export { providerFor } from "./infrastructure/hosts";
export { credentials, desktop, git, github, hostGet } from "./infrastructure/tauri";
// Sin repositorio abierto: la ruta vacía hace que Git use la configuración del usuario.
export const azureRepos = (org: string) => listAzureRepos(org, (url) => hostGet("", url));
