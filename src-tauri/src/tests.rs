//! Casos de uso contra repositorios reales, con los adaptadores de producción.

use std::path::Path;

use crate::application::repository::RepositoryService;
use crate::infrastructure::git_cli::git;
use std::fs;
use tempfile::TempDir;

fn app() -> RepositoryService {
    crate::compose().repos
}

/// Un remoto bare con dos clones, `a` y `b`, que comparten un commit inicial.
struct Fixture {
    _dir: TempDir,
    a: String,
    b: String,
}

fn configure(path: &str) {
    for (k, v) in [
        ("user.name", "Test"),
        ("user.email", "test@example.com"),
        ("commit.gpgsign", "false"),
    ] {
        git(path, &["config", k, v]).unwrap();
    }
}

fn write(path: &str, file: &str, text: &str) {
    fs::write(Path::new(path).join(file), text).unwrap();
}

fn read(path: &str, file: &str) -> String {
    fs::read_to_string(Path::new(path).join(file)).unwrap()
}

fn save(path: &str, file: &str, text: &str) {
    write(path, file, text);
    app().stage(path, &[file.into()]).unwrap();
    app().commit(path, &format!("cambia {file}")).unwrap();
}

fn fixture() -> Fixture {
    let dir = TempDir::new().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    git(&root, &["init", "-q", "--bare", "-b", "main", "remote.git"]).unwrap();
    let url = format!("{root}/remote.git");
    let clone = |name: &str| {
        fs::create_dir(dir.path().join(name)).unwrap();
        let path = app().clone_repo(&url, &format!("{root}/{name}")).unwrap();
        configure(&path);
        path
    };
    let a = clone("a");
    // Sin conversión de finales de línea, sea cual sea la configuración de la máquina.
    save(&a, ".gitattributes", "* -text\n");
    save(&a, "f.txt", "base\n");
    app().sync(&a).unwrap(); // publica la rama
    let b = clone("b");
    Fixture { _dir: dir, a, b }
}

#[test]
fn sync_rebases_diverged_branches_and_keeps_local_changes() {
    let f = fixture();
    save(&f.a, "a.txt", "a\n");
    app().sync(&f.a).unwrap();
    save(&f.b, "b.txt", "b\n");
    write(&f.b, "f.txt", "sin guardar\n");
    assert_eq!(app().sync(&f.b).unwrap(), None);

    let s = app().reader.status(&f.b).unwrap();
    assert_eq!((s.ahead, s.behind), (0, 0));
    assert_eq!(read(&f.b, "a.txt"), "a\n");
    assert_eq!(read(&f.b, "f.txt"), "sin guardar\n");
    app().sync(&f.a).unwrap();
    assert_eq!(read(&f.a, "b.txt"), "b\n");
}

#[test]
fn sync_conflict_restores_the_branch() {
    let f = fixture();
    save(&f.a, "f.txt", "de a\n");
    app().sync(&f.a).unwrap();
    save(&f.b, "f.txt", "de b\n");
    write(&f.b, "nuevo.txt", "x");
    let head = git(&f.b, &["rev-parse", "HEAD"]).unwrap();

    assert!(app().sync(&f.b).is_err());
    assert_eq!(git(&f.b, &["rev-parse", "HEAD"]).unwrap(), head);
    assert_eq!(read(&f.b, "f.txt"), "de b\n");
    let s = app().reader.status(&f.b).unwrap();
    assert!(!s.in_progress);
    assert_eq!((s.ahead, s.behind, s.files.len()), (1, 1, 1));
}

#[test]
fn sync_warns_when_local_changes_end_in_the_stash() {
    let f = fixture();
    save(&f.a, "f.txt", "de a\n");
    app().sync(&f.a).unwrap();
    write(&f.b, "f.txt", "sin guardar\n");
    assert!(app().sync(&f.b).unwrap().is_some());
    assert_eq!(app().reader.stashes(&f.b).unwrap().len(), 1);
}

#[test]
fn sync_does_not_push_to_a_differently_named_upstream() {
    let f = fixture();
    git(&f.a, &["config", "push.default", "simple"]).unwrap();
    git(&f.a, &["switch", "-q", "-c", "feature", "origin/main"]).unwrap();
    save(&f.a, "a.txt", "a\n");
    assert!(app().sync(&f.a).is_err());
    app().fetch(&f.b).unwrap();
    assert_eq!(app().reader.status(&f.b).unwrap().behind, 0);
}

#[test]
fn auto_stash_carries_changes_or_keeps_them_safe() {
    let f = fixture();
    git(&f.a, &["switch", "-q", "-c", "otra"]).unwrap();
    save(&f.a, "f.txt", "otra\n");
    app().sync(&f.a).unwrap();

    // `b` solo tiene la rama remota: se crea la local y viajan los archivos nuevos.
    app().fetch(&f.b).unwrap();
    write(&f.b, "nuevo.txt", "x");
    let switch =
        |path: &str, name: &str, remote, stash| app().switch_branch(path, name, remote, stash);
    assert_eq!(switch(&f.b, "origin/otra", true, true).unwrap(), None);
    assert_eq!(read(&f.b, "nuevo.txt"), "x");
    assert_eq!(app().reader.status(&f.b).unwrap().branch.unwrap(), "otra");

    // Con conflicto: sin auto-stash no se cambia; con él, el stash conserva los cambios.
    write(&f.a, "f.txt", "sin guardar\n");
    assert!(switch(&f.a, "main", false, false).is_err());
    assert_eq!(read(&f.a, "f.txt"), "sin guardar\n");
    assert!(switch(&f.a, "main", false, true).unwrap().is_some());
    let kept = app().reader.stashes(&f.a).unwrap();
    assert_eq!(kept.len(), 1);

    git(&f.a, &["reset", "-q", "--hard"]).unwrap();
    switch(&f.a, "otra", false, false).unwrap();
    app().stash_pop(&f.a, &kept[0].oid).unwrap();
    assert_eq!(read(&f.a, "f.txt"), "sin guardar\n");
}

#[test]
fn stage_and_unstage_work_before_the_first_commit() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().to_string_lossy().into_owned();
    git(&path, &["init", "-q"]).unwrap();
    configure(&path);
    // Los corchetes serían un patrón si el pathspec no fuera literal.
    fs::create_dir(dir.path().join("sub")).unwrap();
    write(&path, "sub/ñ [1].txt", "x");
    let staged = || {
        let files = serde_json::to_value(app().reader.status(&path).unwrap().files).unwrap();
        assert_eq!(files[0]["path"], "sub/ñ [1].txt");
        files[0]["staged"].as_bool().unwrap()
    };
    assert!(!staged());
    // También desde una subcarpeta del repositorio.
    app()
        .stage(&format!("{path}/sub"), &["sub/ñ [1].txt".into()])
        .unwrap();
    assert!(staged());
    app().unstage(&path, &["sub/ñ [1].txt".into()]).unwrap();
    assert!(!staged());
}

#[test]
fn blame_and_history_follow_renames_and_uncommitted_lines() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().to_string_lossy().into_owned();
    git(&path, &["init", "-q"]).unwrap();
    configure(&path);
    save(&path, "viejo ñ.txt", "uno\ndos\ntres\n");
    git(&path, &["mv", "viejo ñ.txt", "nuevo [1].txt"]).unwrap();
    app().commit(&path, "renombra").unwrap();
    write(&path, "nuevo [1].txt", "uno\ndos\ntres\n\n");

    let blame = app().git.blame(&path, "nuevo [1].txt", None).unwrap();
    let texts: Vec<_> = blame.lines.iter().map(|l| l.text.as_str()).collect();
    assert_eq!(texts, ["uno", "dos", "tres", ""]);
    assert!(blame.lines[3].oid.bytes().all(|b| b == b'0'));
    let first = &blame.commits[&blame.lines[0].oid];
    assert_eq!(
        (first.author.as_str(), first.path.as_str()),
        ("Test", "viejo ñ.txt")
    );

    let history = app()
        .git
        .file_history(&path, "nuevo [1].txt", None)
        .unwrap();
    let steps: Vec<_> = history
        .iter()
        .map(|c| (c.file.status, c.file.path.as_str()))
        .collect();
    assert_eq!(
        steps,
        [("renamed", "nuevo [1].txt"), ("added", "viejo ñ.txt")]
    );
    assert_eq!(history[0].file.old_path.as_deref(), Some("viejo ñ.txt"));
    assert!(app()
        .git
        .blame(&path, "nuevo [1].txt", Some("--help"))
        .is_err());
}

#[test]
fn quick_versions_save_only_the_target_and_restore_a_copy() {
    let dir = TempDir::new().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    write(&root, "informe.docx", "uno");
    write(&root, "otro.txt", "x");
    let file = dir.path().join("informe.docx").to_string_lossy().into_owned();

    app().save_version(&file, "primera", "Ana").unwrap();
    let target = app().target(&root).unwrap();
    assert_eq!(target.files.len(), 1, "otro.txt no se pidió guardar");
    let first = git(&root, &["rev-parse", "HEAD"]).unwrap();

    write(&root, "informe.docx", "dos");
    app().save_version(&root, "segunda", "Ana").unwrap();
    assert!(app().save_version(&root, "nada", "Ana").is_err());

    let copy = app().restore_copy(&root, &first, "informe.docx").unwrap();
    assert_eq!(fs::read_to_string(&copy).unwrap(), "uno");
    assert_eq!(read(&root, "informe.docx"), "dos");
    assert_ne!(app().restore_copy(&root, &first, "informe.docx").unwrap(), copy);
}

#[test]
fn quick_versions_refuse_the_home_folder() {
    let home = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).unwrap();
    if app().target(&home).unwrap().root.is_none() {
        assert!(app().save_version(&home, "no", "Ana").is_err());
        assert!(app().target(&home).unwrap().root.is_none());
    }
}

/// Toca el menú real del usuario: solo a mano, con `cargo test -- --ignored`.
#[test]
#[ignore]
fn context_menu_installs_and_uninstalls() {
    crate::infrastructure::context_menu::set(true).unwrap();
    crate::infrastructure::context_menu::set(false).unwrap();
}
