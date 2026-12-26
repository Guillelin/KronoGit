import { FolderOpen, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { usePipelines } from "../application/usePipelines";
import { useRepository, type RepoAction } from "../application/useRepository";
import { useStored } from "../application/useStored";
import { desktop, git, hostGet, providerFor } from "../container";
import type { FileChange, FileTarget } from "../domain/git";
import { AboutModal } from "./components/AboutModal";
import { AccountsModal } from "./components/AccountsModal";
import { ActionsPanel } from "./components/ActionsPanel";
import { BranchModal } from "./components/BranchModal";
import { TagModal } from "./components/TagModal";
import { CloneModal } from "./components/CloneModal";
import { CommitBox } from "./components/CommitBox";
import { CommitGraph } from "./components/CommitGraph";
import { DiffViewer } from "./components/DiffViewer";
import { Mascot } from "./components/Mascot";
import { Sidebar } from "./components/Sidebar";
import { Splitter } from "./components/Splitter";
import { SyncBar } from "./components/SyncBar";
import { Tour } from "./components/Tour";
import { HelpModal } from "./components/HelpModal";
import { useTheme } from "./useTheme";

const SIDEBAR = 288;
const DETAIL = 560;
const COMMIT_BOX = 300;

export default function App({ initialPath }: { initialPath?: string }) {
  const [repos, setRepos] = useStored<string[]>("repos", []);
  const [active, setActive] = useStored<string | null>("active", null);
  const [autoStash, setAutoStash] = useStored("autoStash", true);
  const [sidebarSize, setSidebarSize] = useStored("size.sidebar", SIDEBAR);
  const [detailSize, setDetailSize] = useStored("size.detail", DETAIL);
  const [commitBoxSize, setCommitBoxSize] = useStored("size.commitBox", COMMIT_BOX);
  const [theme, toggleTheme] = useTheme();
  const [cloneUrl, setCloneUrl] = useState("");
  const [oid, setOid] = useState<string | null>(null);
  const [file, setFile] = useState<FileChange | null>(null);
  /** Archivo a mostrar al abrir un commit desde la autoría o el historial. */
  const [focus, setFocus] = useState<string | null>(null);
  const [tab, setTab] = useState<"diff" | "ci">("diff");
  const [modal, setModal] = useState<"about" | "accounts" | "branch" | "clone" | "tag" | "tour" | null>(null);

  const { snapshot, busy, happy, notice, setNotice, run, loadMore } = useRepository(git, active);
  const status = snapshot?.status ?? null;
  const remoteUrl = status?.remoteUrl;
  const provider = useMemo(() => (active && remoteUrl ? providerFor(remoteUrl, (url, accept) => hostGet(active, url, accept)) : null), [active, remoteUrl]);
  const { runs, error: runsError, reload: loadRuns, statuses } = usePipelines(provider);

  const network = async (label: string, action: RepoAction) => {
    if (await run(label, action)) void loadRuns();
  };

  function selectCommit(next: string | null, path: string | null = null) {
    setOid(next);
    setFile(null);
    setFocus(path);
  }

  function selectRepo(path: string | null) {
    if (path === active) return;
    setActive(path);
    selectCommit(null);
    setNotice(null);
  }

  async function addRepo(path: string) {
    try {
      // El backend devuelve la raíz aunque se elija una subcarpeta.
      const root = (await git.status(path)).path;
      setRepos((list) => (list.includes(root) ? list : [...list, root]));
      selectRepo(root);
    } catch (e) {
      setNotice({ text: String(e), error: true });
    }
  }

  // El menú del clic derecho queda activo sin pasos extra, salvo que se haya quitado desde «Acerca de».
  useEffect(() => {
    if (!import.meta.env.DEV && !localStorage.getItem("menuOff")) void desktop.setContextMenu(true).catch(() => {});
  }, []);

  // «Abrir en KronoGit» desde el explorador.
  useEffect(() => {
    if (!initialPath) return;
    void git.target(initialPath).then(
      ({ root }) => (root ? addRepo(root) : setNotice({ text: "Esa carpeta todavía no tiene versiones guardadas.", error: true })),
      (e) => setNotice({ text: String(e), error: true }),
    );
  }, [initialPath]);

  async function openRepo() {
    const path = await desktop.pickFolder();
    if (path) await addRepo(path);
  }

  function switchBranch(name: string, remote: boolean) {
    void run("Cambiando…", (path) => git.switchBranch(path, name, remote, autoStash));
  }

  function popOut(target: FileTarget) {
    desktop.openFileWindow(target).catch((e) => setNotice({ text: `No se pudo abrir la ventana: ${e}`, error: true }));
  }

  // Tras una recarga, el archivo puede haberse incluido, excluido o confirmado.
  const currentFile =
    (file && (status?.files.find((f) => f.path === file.path && f.staged === file.staged) ?? status?.files.find((f) => f.path === file.path))) || null;

  return (
    <div className="flex h-full flex-col">
      <SyncBar
        status={status}
        busy={busy}
        mood={busy ? "working" : notice?.error ? "sad" : happy ? "happy" : "idle"}
        onBranch={() => setModal("branch")}
        onFetch={() => network("Consultando…", git.fetch)}
        onPull={() => network("Bajando…", git.pull)}
        onPush={() => network("Subiendo…", git.push)}
        onSync={() => network("Sincronizando…", git.sync)}
        light={theme === "light"}
        onTheme={toggleTheme}
        onAccounts={() => setModal("accounts")}
        onAbout={() => setModal("about")}
        onTour={() => setModal("tour")}
      />
      {status?.inProgress && (
        <p className="shrink-0 bg-warn/15 px-3 py-2 text-warn">
          Hay un merge o rebase a medias. Resuelve los conflictos, incluye los archivos y termínalo antes de sincronizar.
        </p>
      )}
      {notice && (
        <div role="alert" className={`slide-in flex shrink-0 items-start gap-2 px-3 py-2 ${notice.error ? "bg-bad/15" : "bg-warn/15"}`}>
          <p className="max-h-32 flex-1 overflow-y-auto break-words whitespace-pre-wrap select-text">{notice.text}</p>
          <button className="icon-btn" aria-label="Cerrar aviso" onClick={() => setNotice(null)}>
            <X size={14} />
          </button>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <aside className="flex min-w-52 flex-col bg-panel" style={{ flex: `0 1 ${sidebarSize}px` }}>
          <Sidebar
            repos={repos}
            active={active}
            refs={snapshot?.refs ?? null}
            branch={status?.branch ?? null}
            busy={!!busy}
            autoStash={autoStash}
            onAutoStash={setAutoStash}
            onOpen={openRepo}
            onClone={() => setModal("clone")}
            onSelectRepo={selectRepo}
            onForgetRepo={(path) => {
              setRepos((list) => list.filter((r) => r !== path));
              if (path === active) selectRepo(null);
            }}
            onSelectCommit={selectCommit}
            onSwitch={switchBranch}
            onStashPop={(stash) => run("Recuperando…", (path) => git.stashPop(path, stash))}
            onNewTag={() => setModal("tag")}
          />
          {status && (
            <>
              <Splitter label="Tamaño del panel de commit" axis="y" target="next" initial={COMMIT_BOX} min={200} onSize={setCommitBoxSize} />
              <div className="flex min-h-50 flex-col" style={{ flex: `0 1 ${commitBoxSize}px` }}>
                <CommitBox
                  key={status.path}
                  status={status}
                  busy={!!busy}
                  selected={oid ? null : currentFile}
                  onSelect={(f) => {
                    setOid(null);
                    setFile(f);
                    setTab("diff");
                  }}
                  onStage={(files, staged) => {
                    const paths = files.flatMap((f) => (f.oldPath ? [f.path, f.oldPath] : [f.path]));
                    void run("Preparando…", (path) => (staged ? git.stage(path, paths) : git.unstage(path, paths)), false);
                  }}
                  onStash={(files) => {
                    const paths = [...new Set(files.flatMap((f) => (f.oldPath ? [f.path, f.oldPath] : [f.path])))];
                    void run("Guardando en stash…", (path) => git.stashFiles(path, paths));
                  }}
                  onIgnore={(files, byName) => void run("Ignorando…", (path) => git.ignore(path, files.map((f) => f.path), byName), false)}
                  onCommit={(message) => run("Guardando…", (path) => git.commit(path, message))}
                />
              </div>
            </>
          )}
        </aside>
        <Splitter label="Ancho de la barra lateral" axis="x" target="previous" initial={SIDEBAR} min={208} onSize={setSidebarSize} />
        {snapshot && status ? (
          <>
            <CommitGraph
              key={status.path}
              graph={snapshot.graph}
              changes={new Set(status.files.map((f) => f.path)).size}
              selected={oid}
              statuses={statuses}
              onSelect={(next) => selectCommit(next)}
              onMore={loadMore}
            />
            <Splitter label="Ancho del panel de detalle" axis="x" target="next" initial={DETAIL} min={280} onSize={setDetailSize} />
            <aside className="flex min-w-70 flex-col bg-panel" style={{ flex: `0 1 ${detailSize}px` }}>
              <div className="flex h-9 shrink-0 border-b border-line px-2">
                {(["diff", "ci"] as const).map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    className="border-b-2 border-transparent px-3 text-muted hover:text-ink aria-pressed:border-accent aria-pressed:text-ink"
                    onClick={() => setTab(t)}
                  >
                    {t === "diff" ? "Cambios" : "CI/CD"}
                  </button>
                ))}
              </div>
              {tab === "diff" ? (
                <DiffViewer status={status} oid={oid} file={currentFile} focus={focus} onOpenCommit={selectCommit} onPopOut={popOut} />
              ) : (
                <ActionsPanel key={status.path} provider={provider} runs={runs} error={runsError} oid={oid} onReload={loadRuns} />
              )}
            </aside>
          </>
        ) : (
          !active && (
            <div className="flex min-w-0 flex-1 overflow-y-auto p-4">
              <div className="m-auto w-full max-w-xl space-y-4 text-center">
                <div className="mascot-float flex justify-center">
                  <Mascot size={90} />
                </div>
                <p className="text-[15px]">Hola, soy Krono. Abre un repositorio para ver su historial.</p>
                <div className="flex justify-center gap-2">
                  <button className="btn btn-primary" onClick={openRepo}>
                    <FolderOpen size={14} /> Abrir carpeta
                  </button>
                  <button className="btn" onClick={() => setModal("clone")}>
                    Clonar repositorio
                  </button>
                </div>
                <Tour />
              </div>
            </div>
          )
        )}
      </div>
      {modal === "tour" && <HelpModal onClose={() => setModal(null)} />}
      {modal === "about" && <AboutModal onClose={() => setModal(null)} />}
      {modal === "tag" && snapshot && status && (
        <TagModal
          tags={snapshot.refs.tags.map((t) => t.name)}
          status={status}
          onClose={() => setModal(null)}
          onCreate={(name, message, push) => {
            setModal(null);
            void run(push ? "Publicando versión…" : "Creando etiqueta…", (path) => git.createTag(path, name, message, push));
          }}
        />
      )}
      {modal === "branch" && snapshot && (
        <BranchModal
          refs={snapshot.refs}
          branch={status?.branch ?? null}
          autoStash={autoStash}
          onAutoStash={setAutoStash}
          onClose={() => setModal(null)}
          onSwitch={(name, remote) => {
            setModal(null);
            switchBranch(name, remote);
          }}
        />
      )}
      {modal === "accounts" && <AccountsModal remoteUrl={remoteUrl ?? null} onClose={() => setModal(null)} onChanged={loadRuns} onClone={(url) => {
        setCloneUrl(url);
        setModal("clone");
      }} />}
      {modal === "clone" && (
        <CloneModal
          initialUrl={cloneUrl}
          onClose={() => {
            setCloneUrl("");
            setModal(null);
          }}
          onCloned={(path) => {
            setCloneUrl("");
            setModal(null);
            void addRepo(path);
          }}
        />
      )}
    </div>
  );
}
