//! Extensión de shell: cuatro iconos superpuestos según el estado en Git.

mod status;

use std::ffi::{c_void, OsString};
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};

use status::State;
use windows::core::{implement, IUnknown, Interface, Ref, Result, BOOL, GUID, HRESULT, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CLASS_E_CLASSNOTAVAILABLE, CLASS_E_NOAGGREGATION, E_FAIL, E_POINTER, HMODULE, S_FALSE, S_OK};
use windows::Win32::System::Com::{IClassFactory, IClassFactory_Impl};
use windows::Win32::System::LibraryLoader::{GetModuleFileNameW, GetModuleHandleExW, GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS};
use windows::Win32::UI::Shell::{IShellIconOverlayIdentifier, IShellIconOverlayIdentifier_Impl, SHChangeNotify, SHCNE_UPDATEDIR, SHCNF_PATHW};

/// Deben coincidir con los de `instalar.ps1`.
const HANDLERS: [(u128, State, &str); 4] = [
    (0x6b1d0c10_4f2a_4f7e_9a51_1c7e2b9d0a01, State::Clean, "clean.ico"),
    (0x6b1d0c10_4f2a_4f7e_9a51_1c7e2b9d0a02, State::Modified, "modified.ico"),
    (0x6b1d0c10_4f2a_4f7e_9a51_1c7e2b9d0a03, State::Added, "added.ico"),
    (0x6b1d0c10_4f2a_4f7e_9a51_1c7e2b9d0a04, State::Conflicted, "conflicted.ico"),
];

const ISIOI_ICONFILE: u32 = 1;

#[implement(IShellIconOverlayIdentifier)]
struct Overlay {
    state: State,
    icon: &'static str,
}

fn repaint(folder: &Path) {
    let wide: Vec<u16> = folder.as_os_str().encode_wide().chain([0]).collect();
    unsafe { SHChangeNotify(SHCNE_UPDATEDIR, SHCNF_PATHW, Some(wide.as_ptr().cast()), None) };
}

/// Carpeta donde está la DLL; ahí van también los iconos.
fn module_folder() -> Option<PathBuf> {
    let mut module = HMODULE::default();
    let mut buffer = [0u16; 1024];
    let length = unsafe {
        let here = PCWSTR(module_folder as *const () as *const u16);
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS, here, &mut module).ok()?;
        GetModuleFileNameW(Some(module), &mut buffer) as usize
    };
    PathBuf::from(OsString::from_wide(&buffer[..length])).parent().map(Path::to_path_buf)
}

impl IShellIconOverlayIdentifier_Impl for Overlay_Impl {
    fn IsMemberOf(&self, path: &PCWSTR, _attributes: u32) -> Result<()> {
        let no = || Err(S_FALSE.into());
        if path.is_null() {
            return no();
        }
        let path = PathBuf::from(OsString::from_wide(unsafe { path.as_wide() }));
        // Las rutas de red pueden tardar mucho: no se miran.
        if path.as_os_str().to_string_lossy().starts_with(r"\\") {
            return no();
        }
        // Un pánico que cruzara COM cerraría el Explorador.
        let state = std::panic::catch_unwind(|| status::lookup(&path, repaint)).ok().flatten();
        if state == Some(self.state) {
            Ok(())
        } else {
            no()
        }
    }

    fn GetOverlayInfo(&self, file: PWSTR, max: i32, index: *mut i32, flags: *mut u32) -> Result<()> {
        let icon = module_folder().ok_or(E_FAIL)?.join(self.icon);
        let wide: Vec<u16> = icon.as_os_str().encode_wide().chain([0]).collect();
        if file.is_null() || index.is_null() || flags.is_null() || wide.len() > max.max(0) as usize {
            return Err(E_FAIL.into());
        }
        unsafe {
            std::ptr::copy_nonoverlapping(wide.as_ptr(), file.0, wide.len());
            *index = 0;
            *flags = ISIOI_ICONFILE;
        }
        Ok(())
    }

    fn GetPriority(&self) -> Result<i32> {
        Ok(0)
    }
}

#[implement(IClassFactory)]
struct Factory(State, &'static str);

impl IClassFactory_Impl for Factory_Impl {
    fn CreateInstance(&self, outer: Ref<IUnknown>, iid: *const GUID, object: *mut *mut c_void) -> Result<()> {
        if !outer.is_null() {
            return Err(CLASS_E_NOAGGREGATION.into());
        }
        let overlay: IShellIconOverlayIdentifier = Overlay { state: self.0, icon: self.1 }.into();
        unsafe { overlay.query(iid, object).ok() }
    }

    fn LockServer(&self, _lock: BOOL) -> Result<()> {
        Ok(())
    }
}

/// # Safety
/// La llama COM con punteros válidos.
#[no_mangle]
pub unsafe extern "system" fn DllGetClassObject(class: *const GUID, iid: *const GUID, object: *mut *mut c_void) -> HRESULT {
    if class.is_null() || iid.is_null() || object.is_null() {
        return E_POINTER;
    }
    match HANDLERS.iter().find(|h| GUID::from_u128(h.0) == *class) {
        Some(&(_, state, icon)) => {
            let factory: IClassFactory = Factory(state, icon).into();
            factory.query(iid, object)
        }
        None => CLASS_E_CLASSNOTAVAILABLE,
    }
}

/// Hay hilos consultando Git: la DLL no se descarga mientras viva el proceso.
#[no_mangle]
pub extern "system" fn DllCanUnloadNow() -> HRESULT {
    if true { S_FALSE } else { S_OK }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;
    use std::time::Duration;

    /// Como el Explorador: pide la fábrica, crea el objeto y pregunta por una ruta.
    fn ask(handler: usize, path: &Path) -> HRESULT {
        unsafe {
            let mut raw = std::ptr::null_mut();
            DllGetClassObject(&GUID::from_u128(HANDLERS[handler].0), &IClassFactory::IID, &mut raw).unwrap();
            let factory = IClassFactory::from_raw(raw);
            let overlay: IShellIconOverlayIdentifier = factory.CreateInstance(None).unwrap();
            let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
            (overlay.vtable().IsMemberOf)(overlay.as_raw(), PCWSTR(wide.as_ptr()), 0)
        }
    }

    #[test]
    fn marks_files_and_folders_by_state() {
        let dir = tempfile::TempDir::new().unwrap();
        let root = dir.path();
        let git = |args: &[&str]| assert!(Command::new("git").current_dir(root).args(args).output().unwrap().status.success());
        std::fs::create_dir(root.join("docs")).unwrap();
        for file in ["igual.txt", "cambia.txt", "docs/borrado.txt"] {
            std::fs::write(root.join(file), "uno").unwrap();
        }
        git(&["init", "-q"]);
        git(&["add", "-A"]);
        git(&["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", "x"]);
        std::fs::write(root.join("cambia.txt"), "dos").unwrap();
        std::fs::write(root.join("Nuevo.txt"), "x").unwrap();
        std::fs::remove_file(root.join("docs/borrado.txt")).unwrap();

        // La primera consulta solo lanza la lectura.
        assert_eq!(ask(0, &root.join("igual.txt")), S_FALSE);
        std::thread::sleep(Duration::from_secs(2));

        assert_eq!(ask(0, &root.join("igual.txt")), S_OK);
        assert_eq!(ask(1, &root.join("cambia.txt")), S_OK);
        assert_eq!(ask(0, &root.join("cambia.txt")), S_FALSE);
        assert_eq!(ask(2, &root.join("Nuevo.txt")), S_OK);
        assert_eq!(ask(1, &root.join("docs")), S_OK, "borrar un archivo marca su carpeta");
        assert_eq!(ask(1, root), S_OK);
        assert_eq!(ask(1, &root.join(".git")), S_FALSE);
    }

    #[test]
    fn porcelain_conflicts_and_renames() {
        let states = status::parse("a/b.txt\0", "UU a/b.txt\0R  nuevo\0viejo\0");
        assert_eq!(states["a"], State::Conflicted);
        assert_eq!(states["nuevo"], State::Modified);
        assert!(!states.contains_key("viejo"));
    }
}
