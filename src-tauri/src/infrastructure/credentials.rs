//! Credenciales mediante `git credential` y Git Credential Manager (GCM).

use std::process::Stdio;

use super::git_cli::{git_command, run};
use crate::application::ports::CredentialStore;
use crate::domain::models::Credential;
use crate::domain::Res;

pub struct GitCredentials;

/// Ejecuta `git credential <action>`. Solo `interactive` puede abrir ventanas de inicio de sesión.
fn git_credential(cwd: &str, action: &str, input: &str, interactive: bool) -> Res<String> {
    let mut cmd = git_command(cwd);
    if interactive {
        // El usuario pulsó «iniciar sesión»: un `never` heredado del entorno no debe impedirlo.
        cmd.env_remove("GCM_INTERACTIVE");
    } else {
        cmd.env("GCM_INTERACTIVE", "never");
    }
    cmd.env("GIT_ASKPASS", "").env("SSH_ASKPASS", "").args([
        "-c",
        "core.askPass=",
        // Azure DevOps guarda una credencial por organización, que va en la ruta.
        "-c",
        "credential.https://dev.azure.com.useHttpPath=true",
        "credential",
        action,
    ]);
    run(cmd, &format!("{input}\n\n"))
}

fn gcm_github(args: &[&str]) -> Res<String> {
    let mut cmd = git_command(&temp_dir());
    cmd.env_remove("GCM_INTERACTIVE");
    // En macOS la ventana de GCM no se cierra tras el login en el navegador y deja la app esperando.
    #[cfg(target_os = "macos")]
    cmd.env("GCM_GUI_PROMPT", "false")
        .env("GCM_GITHUB_AUTHMODES", "browser");
    cmd.args(["credential-manager", "github"])
        .args(args)
        .stdin(Stdio::null());
    let out = cmd
        .output()
        .map_err(|e| format!("No se pudo ejecutar git (¿está instalado y en el PATH?): {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if !out.status.success() {
        return Err(if stderr.contains("is not a git command") {
            "Falta Git Credential Manager. Viene con Git para Windows; en macOS se instala aparte."
                .into()
        } else {
            format!("{stderr}\n{stdout}").trim().to_string()
        });
    }
    // Sin terminal, GCM en macOS escribe la salida (p. ej. la lista de cuentas) por stderr.
    Ok(if stdout.is_empty() { stderr } else { stdout })
}

/// Nombres de usuario de GitHub en la salida de `list`, sin líneas de aviso de GCM.
fn github_users(out: &str) -> Vec<String> {
    out.lines()
        .map(str::trim)
        .filter(|l| {
            !l.is_empty()
                && l.len() <= 39
                && l.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        })
        .map(String::from)
        .collect()
}

/// Organizaciones que aparecen en la salida de `cmdkey /list`.
#[cfg(any(windows, test))]
fn parse_azure_orgs(list: &str) -> Vec<String> {
    let mut orgs: Vec<String> = list
        .lines()
        .filter_map(|l| l.trim().split_once("git:https://dev.azure.com/"))
        .map(|(_, org)| org.trim_end_matches('/').to_string())
        .filter(|org| !org.is_empty() && !org.contains('/'))
        .collect();
    orgs.sort();
    orgs.dedup();
    orgs
}

fn temp_dir() -> String {
    std::env::temp_dir().to_string_lossy().into()
}

impl CredentialStore for GitCredentials {
    fn find(&self, path: Option<&str>, url: &str) -> Option<Credential> {
        let cwd = path.map_or_else(temp_dir, String::from);
        let out = git_credential(&cwd, "fill", &format!("url={url}"), false).ok()?;
        let field = |key: &str| {
            out.lines()
                .find_map(|l| l.strip_prefix(key)?.strip_prefix('='))
                .map(String::from)
        };
        Some(Credential {
            user: field("username").unwrap_or_default(),
            secret: field("password")?,
        })
    }

    fn login(&self, url: &str) -> Res<()> {
        let filled = git_credential(&temp_dir(), "fill", &format!("url={url}"), true)
            .map_err(|e| format!("No se completó el inicio de sesión.\n\n{e}"))?;
        git_credential(&temp_dir(), "approve", &filled, false).map(drop)
    }

    fn logout(&self, url: &str) -> Res<()> {
        // El gestor solo borra la credencial si se le pasa completa.
        let filled = git_credential(&temp_dir(), "fill", &format!("url={url}"), false)?;
        git_credential(&temp_dir(), "reject", &filled, false).map(drop)
    }

    fn github_accounts(&self) -> Res<Vec<String>> {
        Ok(github_users(&gcm_github(&["list"])?))
    }

    /// Espera a que el usuario termine en la ventana de GCM o la cierre.
    fn github_login(&self) -> Res<()> {
        gcm_github(&["login"]).map(drop)
    }

    fn github_logout(&self, name: &str) -> Res<()> {
        gcm_github(&["logout", name]).map(drop)
    }

    /// GCM no lista sus sesiones de Azure, pero en Windows están en el Administrador de credenciales.
    fn azure_orgs(&self) -> Vec<String> {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            let mut cmd = std::process::Command::new("cmdkey");
            cmd.arg("/list").creation_flags(0x0800_0000); // CREATE_NO_WINDOW
            run(cmd, "").map_or_else(|_| vec![], |out| parse_azure_orgs(&out))
        }
        #[cfg(not(windows))]
        vec![]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn github_users_skip_gcm_messages() {
        let out = "info: algo\nGuillelin\n\nwarning: x y\nother-user\n";
        assert_eq!(github_users(out), ["Guillelin", "other-user"]);
    }

    #[test]
    fn azure_orgs_come_from_the_credential_list() {
        let list = "    Destino: LegacyGeneric:target=git:https://dev.azure.com/org-b\r\n    Tipo: Genérico\r\n    Target: LegacyGeneric:target=git:https://dev.azure.com/org-a\n    Target: LegacyGeneric:target=git:https://github.com\n";
        assert_eq!(parse_azure_orgs(list), ["org-a", "org-b"]);
    }
}
