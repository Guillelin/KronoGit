//! Inicio y cierre de sesión en los hosts remotos.

use std::sync::Arc;

use url::Url;

use super::ports::{CredentialStore, HostApi};
use crate::domain::Res;

pub struct AccountService {
    pub store: Arc<dyn CredentialStore>,
    pub hosts: Arc<dyn HostApi>,
}

impl AccountService {
    pub fn github_login(&self) -> Res<()> {
        self.store.github_login()?;
        self.hosts.forget_credentials();
        Ok(())
    }

    pub fn github_logout(&self, name: &str) -> Res<()> {
        // Solo nombres de la lista, para que nunca se interpreten como opciones.
        if !self.store.github_accounts()?.iter().any(|n| n == name) {
            return Err("Esa cuenta ya no está guardada.".into());
        }
        self.store.github_logout(name)?;
        self.hosts.forget_credentials();
        Ok(())
    }

    pub fn exists(&self, url: &str) -> Res<bool> {
        Ok(self.store.find(None, &session_url(url)?).is_some())
    }

    pub fn login(&self, url: &str) -> Res<()> {
        self.store.login(&session_url(url)?)?;
        self.hosts.forget_credentials();
        Ok(())
    }

    pub fn logout(&self, url: &str) -> Res<()> {
        self.store.logout(&session_url(url)?)?;
        self.hosts.forget_credentials();
        Ok(())
    }
}

/// Solo HTTPS y sin usuario; `Url` además garantiza que no haya saltos de línea que inyecten campos.
fn session_url(url: &str) -> Res<String> {
    let url = Url::parse(url).map_err(|_| "La dirección no es válida.")?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() {
        return Err("La dirección debe empezar por https:// y no llevar usuario.".into());
    }
    Ok(url.to_string().trim_end_matches('/').into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_urls_are_https_without_user_or_newlines() {
        let check = |u: &str| session_url(u);
        assert_eq!(check("https://gitlab.com").unwrap(), "https://gitlab.com");
        assert_eq!(
            check("https://dev.azure.com/org").unwrap(),
            "https://dev.azure.com/org"
        );
        assert!(!check("https://gitlab.com/a\nhost=evil.com")
            .unwrap()
            .contains('\n'));
        for bad in [
            "http://gitlab.com",
            "https://yo@gitlab.com",
            "gitlab.com",
            "",
        ] {
            assert!(check(bad).is_err(), "{bad}");
        }
    }
}
