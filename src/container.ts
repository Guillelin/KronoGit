// Raíz de composición: el único lugar que une la interfaz con la infraestructura.
export { providerFor } from "./infrastructure/hosts";
export { credentials, desktop, git, github, hostGet } from "./infrastructure/tauri";
