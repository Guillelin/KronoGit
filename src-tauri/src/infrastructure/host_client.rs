//! GET autenticado a las APIs de GitHub y Azure DevOps. El token nunca llega al webview.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use reqwest::{header, Client, RequestBuilder, StatusCode, Url};

use crate::application::ports::{CredentialStore, HostApi, Pending};
use crate::domain::models::Credential;
use crate::domain::Res;

const MAX_BODY: usize = 5 * 1024 * 1024;

pub struct HostClient {
    client: Client,
    credentials: Arc<dyn CredentialStore>,
    cached: Mutex<HashMap<String, Arc<Credential>>>,
}

impl HostClient {
    pub fn new(credentials: Arc<dyn CredentialStore>) -> Self {
        Self {
            client: Client::new(),
            credentials,
            cached: Mutex::default(),
        }
    }

    async fn fetch(&self, path: String, url: String, accept: String) -> Res<String> {
        let url = Url::parse(&url).map_err(|e| e.to_string())?;
        let candidates = credential_urls(&url)?;
        let key = candidates[0].clone();
        let cached = self.cached.lock().unwrap().get(&key).cloned();
        let credential = match cached {
            Some(c) => Some(c),
            None => {
                let store = self.credentials.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    candidates
                        .iter()
                        .find_map(|u| store.find((!path.is_empty()).then_some(path.as_str()), u))
                        .map(Arc::new)
                })
                .await
                .map_err(|e| e.to_string())?
            }
        };

        let mut req = self
            .client
            .get(url.clone())
            .header(header::USER_AGENT, "KronoGit")
            .header(header::ACCEPT, accept);
        let authenticated = credential.is_some();
        if let Some(c) = credential {
            self.cached.lock().unwrap().insert(key.clone(), c.clone());
            req = authorize(req, url.host_str() == Some("api.github.com"), &c);
        }

        let mut res = req
            .send()
            .await
            .map_err(|e| format!("Sin conexión con el host: {e}"))?;
        let status = res.status();
        // Azure responde 203 con una página de login cuando la credencial no sirve.
        if matches!(
            status,
            StatusCode::UNAUTHORIZED
                | StatusCode::FORBIDDEN
                | StatusCode::NON_AUTHORITATIVE_INFORMATION
        ) {
            self.cached.lock().unwrap().remove(&key);
            return Err(format!(
                "El host denegó el acceso ({}). La credencial guardada en Git no tiene permiso para leer pipelines, o se alcanzó el límite de consultas.",
                status.as_u16()
            ));
        }
        if status == StatusCode::NOT_FOUND && !authenticated {
            return Err("No encontrado. Si el repositorio es privado, haz antes un fetch por HTTPS para que Git guarde tu credencial.".into());
        }
        if !status.is_success() {
            return Err(format!("El host respondió {status}"));
        }

        let mut body = Vec::new();
        while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
            body.extend_from_slice(&chunk);
            if body.len() > MAX_BODY {
                return Err("La respuesta supera los 5 MB; ábrela en la web del host.".into());
            }
        }
        Ok(String::from_utf8_lossy(&body).into())
    }
}

impl HostApi for HostClient {
    fn get(&self, path: String, url: String, accept: String) -> Pending<'_, Res<String>> {
        Box::pin(self.fetch(path, url, accept))
    }

    fn forget_credentials(&self) {
        self.cached.lock().unwrap().clear();
    }
}

/// URLs con las que buscar la credencial. Rechaza cualquier destino fuera de la lista,
/// para que el token solo viaje a su propio host.
fn credential_urls(url: &Url) -> Res<Vec<String>> {
    let org = url.path_segments().and_then(|mut s| s.next()).unwrap_or("");
    match (url.scheme(), url.host_str(), url.port()) {
        ("https", Some("api.github.com"), None) => Ok(vec!["https://github.com".into()]),
        ("https", Some("dev.azure.com"), None) if !org.is_empty() => Ok(vec![
            format!("https://dev.azure.com/{org}"),
            format!("https://{org}.visualstudio.com"),
        ]),
        _ => Err(format!("Host no permitido: {url}")),
    }
}

fn authorize(req: RequestBuilder, github: bool, c: &Credential) -> RequestBuilder {
    // Azure acepta los PAT como Basic y los tokens de Entra ID (JWT) como Bearer.
    if github || c.secret.starts_with("eyJ") {
        req.bearer_auth(&c.secret)
    } else {
        req.basic_auth(&c.user, Some(&c.secret))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credentials_only_go_to_known_hosts() {
        let check = |u: &str| credential_urls(&Url::parse(u).unwrap());
        assert_eq!(
            check("https://api.github.com/repos/a/b").unwrap(),
            ["https://github.com"]
        );
        assert_eq!(
            check("https://dev.azure.com/org/p/_apis").unwrap()[0],
            "https://dev.azure.com/org"
        );
        for bad in [
            "http://api.github.com/x",
            "https://api.github.com:8443/x",
            "https://api.github.com.evil.com/x",
            "https://api.github.com@evil.com/x",
            "https://dev.azure.com/",
        ] {
            assert!(check(bad).is_err(), "{bad}");
        }
    }
}
