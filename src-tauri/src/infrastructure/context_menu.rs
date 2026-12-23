//! Opciones de KronoGit en el clic derecho del explorador de archivos, solo para el usuario actual.

use crate::domain::Res;

/// Argumento de arranque y texto del menú.
const ACTIONS: [(&str, &str); 6] = [
    ("guardar", "Guardar versión"),
    ("versiones", "Ver versiones"),
    ("sincronizar", "Sincronizar"),
    ("bajar", "Bajar cambios"),
    ("subir", "Subir cambios"),
    ("abrir", "Abrir en KronoGit"),
];

pub fn set(enabled: bool) -> Res<()> {
    // Un AppImage se ejecuta desde un montaje temporal: hay que apuntar al archivo original.
    let exe = match std::env::var("APPIMAGE") {
        Ok(path) => path,
        Err(_) => std::env::current_exe()
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .into(),
    };
    platform::set(enabled, &exe)
}

// En Windows 11 aparecen dentro de «Mostrar más opciones».
#[cfg(windows)]
mod platform {
    use super::ACTIONS;
    use crate::domain::Res;
    use crate::infrastructure::git_cli::run;
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    fn reg(args: &[&str]) -> Res<()> {
        let mut cmd = Command::new("reg");
        cmd.args(args).creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        run(cmd, "").map(drop)
    }

    pub fn set(enabled: bool, exe: &str) -> Res<()> {
        // Archivo, carpeta y fondo de una carpeta abierta.
        for (class, arg) in [("*", "%1"), ("Directory", "%1"), (r"Directory\Background", "%V")] {
            let shell = format!(r"HKCU\Software\Classes\{class}\shell");
            let menu = format!(r"{shell}\KronoGit");
            // Se borra lo anterior, incluidas las entradas sueltas de la primera versión.
            // Falla si no estaba, que es justo lo que se quiere.
            for old in ["", ".guardar", ".versiones"] {
                let _ = reg(&["delete", &format!("{menu}{old}"), "/f"]);
            }
            if !enabled {
                continue;
            }
            // `SubCommands` vacío convierte la entrada en un submenú con las claves de `shell`.
            reg(&["add", &menu, "/v", "MUIVerb", "/d", "KronoGit", "/f"])?;
            reg(&["add", &menu, "/v", "Icon", "/d", exe, "/f"])?;
            reg(&["add", &menu, "/v", "SubCommands", "/d", "", "/f"])?;
            for (i, (action, label)) in ACTIONS.iter().enumerate() {
                // Windows ordena las opciones por el nombre de la clave.
                let key = format!(r"{menu}\shell\{i}{action}");
                let command = format!("\"{exe}\" --{action} \"{arg}\"");
                reg(&["add", &key, "/v", "MUIVerb", "/d", label, "/f"])?;
                reg(&["add", &format!(r"{key}\command"), "/ve", "/d", &command, "/f"])?;
            }
        }
        Ok(())
    }
}

#[cfg(unix)]
mod platform {
    use super::ACTIONS;
    use crate::domain::Res;
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use std::path::{Path, PathBuf};

    fn home() -> Res<PathBuf> {
        Ok(std::env::var_os("HOME").ok_or("No se encontró tu carpeta personal.")?.into())
    }

    fn quote(text: &str) -> String {
        format!("'{}'", text.replace('\'', r"'\''"))
    }

    fn write(path: &Path, text: &str) -> Res<()> {
        fs::create_dir_all(path.parent().unwrap())
            .and_then(|_| fs::write(path, text))
            .and_then(|_| fs::set_permissions(path, fs::Permissions::from_mode(0o755)))
            .map_err(|e| format!("No se pudo escribir {}: {e}", path.display()))
    }

    /// Acciones rápidas de Finder.
    #[cfg(target_os = "macos")]
    pub fn set(enabled: bool, exe: &str) -> Res<()> {
        for (action, name) in ACTIONS {
            let label = format!("KronoGit - {name}");
            let bundle = home()?.join(format!("Library/Services/{label}.workflow"));
            if !enabled {
                let _ = fs::remove_dir_all(bundle);
                continue;
            }
            let script = format!("{} --{action} \"$1\" >/dev/null 2>&1 &", quote(exe))
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;");
            write(
                &bundle.join("Contents/Info.plist"),
                &format!(
                    r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict><key>NSServices</key><array><dict>
<key>NSMenuItem</key><dict><key>default</key><string>{label}</string></dict>
<key>NSMessage</key><string>runWorkflowAsService</string>
<key>NSSendFileTypes</key><array><string>public.item</string></array>
</dict></array></dict></plist>
"#
                ),
            )?;
            write(
                &bundle.join("Contents/document.wflow"),
                &format!(
                    r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>actions</key><array><dict><key>action</key><dict>
<key>ActionBundlePath</key><string>/System/Library/Automator/Run Shell Script.action</string>
<key>ActionName</key><string>Run Shell Script</string>
<key>ActionParameters</key><dict>
<key>COMMAND_STRING</key><string>{script}</string>
<key>CheckedForUserDefaultShell</key><true/>
<key>inputMethod</key><integer>1</integer>
<key>shell</key><string>/bin/sh</string>
<key>source</key><string></string>
</dict>
<key>BundleIdentifier</key><string>com.apple.RunShellScript</string>
<key>Class Name</key><string>RunShellScriptAction</string>
</dict></dict></array>
<key>connectors</key><dict/>
<key>workflowMetaData</key><dict>
<key>serviceInputTypeIdentifier</key><string>com.apple.Automator.fileSystemObject</string>
<key>workflowTypeIdentifier</key><string>com.apple.Automator.servicesMenu</string>
</dict>
</dict></plist>
"#
                ),
            )?;
        }
        Ok(())
    }

    /// Scripts de Nautilus, Nemo y Caja, y menú de servicio de Dolphin.
    #[cfg(not(target_os = "macos"))]
    pub fn set(enabled: bool, exe: &str) -> Res<()> {
        let home = home()?;
        let mut dolphin = String::from(
            "[Desktop Entry]\nType=Service\nMimeType=application/octet-stream;inode/directory;\nX-KDE-ServiceTypes=KonqPopupMenu/Plugin\nX-KDE-Submenu=KronoGit\nActions=guardar;versiones;sincronizar;bajar;subir;abrir;\n",
        );
        for (action, label) in ACTIONS {
            // Sin selección (clic en el fondo) se usa la carpeta abierta.
            let script = format!("#!/bin/sh\nexec {} --{action} \"${{1:-$PWD}}\"\n", quote(exe));
            for dir in [".local/share/nautilus/scripts", ".local/share/nemo/scripts", ".config/caja/scripts"] {
                let path = home.join(dir).join("KronoGit").join(label);
                if enabled {
                    write(&path, &script)?;
                } else {
                    let _ = fs::remove_file(path);
                }
            }
            let exec = exe.replace('\\', r"\\").replace('"', "\\\"");
            dolphin.push_str(&format!("\n[Desktop Action {action}]\nName={label}\nExec=\"{exec}\" --{action} %f\n"));
        }
        let path = home.join(".local/share/kio/servicemenus/kronogit.desktop");
        if enabled {
            write(&path, &dolphin)?;
        } else {
            let _ = fs::remove_file(path);
        }
        Ok(())
    }
}
