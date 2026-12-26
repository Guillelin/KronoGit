import { ArrowDown, ArrowUp, ChevronDown, CircleHelp, CloudDownload, GitBranch, Info, Moon, RefreshCw, Sun, UserRound } from "lucide-react";
import type { RepoStatus } from "../../domain/git";
import { Mascot, type Mood } from "./Mascot";
import { UpdateNotice } from "./UpdateNotice";

interface Props {
  status: RepoStatus | null;
  busy: string | null;
  mood: Mood;
  onBranch(): void;
  onFetch(): void;
  onPull(): void;
  onPush(): void;
  onSync(): void;
  light: boolean;
  onTheme(): void;
  onAccounts(): void;
  onAbout(): void;
  onTour(): void;
}

export function SyncBar({ status, busy, mood, onBranch, onFetch, onPull, onPush, onSync, light, onTheme, onAccounts, onAbout, onTour }: Props) {
  const disabled = !!busy || !status?.remoteUrl;
  const blocked = disabled || !status?.branch || status.inProgress;
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <Mascot mood={mood} size={38} />
      {status && (
        <>
          <h1 className="truncate text-[14px] font-semibold" title={status.path}>
            {status.name}
          </h1>
          <button className="btn min-w-0" disabled={!!busy} title="Cambiar de rama" onClick={onBranch}>
            <GitBranch size={14} className="shrink-0 text-accent" />
            <span className="truncate">{status.branch ?? `HEAD en ${status.head?.slice(0, 7)}`}</span>
            <ChevronDown size={13} className="shrink-0 text-muted" />
          </button>
          <div className="ml-auto flex items-center gap-2">
            {!status.remoteUrl && <span className="text-muted">Sin remoto</span>}
            <button className="btn" disabled={disabled} onClick={onFetch} title="Consulta el remoto sin tocar tus archivos (fetch)">
              <CloudDownload size={14} /> Consultar
            </button>
            {status.upstream && (
              <>
                <button className="btn" disabled={blocked} onClick={onPull} title={`Bajar de ${status.upstream} (pull)`}>
                  <ArrowDown size={14} className={status.behind ? "text-warn" : "text-muted"} />
                  <span className="tabular-nums">{status.behind} por bajar</span>
                </button>
                <button className="btn" disabled={blocked} onClick={onPush} title={`Subir a ${status.upstream} (push)`}>
                  <ArrowUp size={14} className={status.ahead ? "text-ok" : "text-muted"} />
                  <span className="tabular-nums">{status.ahead} por subir</span>
                </button>
              </>
            )}
            <button
              className="btn btn-primary min-w-36"
              disabled={blocked || !status.head}
              onClick={onSync}
              title="Baja los cambios, integra tus commits encima y los sube"
            >
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
              {busy ?? (status.upstream ? "Sincronizar" : "Publicar rama")}
            </button>
          </div>
        </>
      )}
      {!status && <span className="ml-auto" />}
      <UpdateNotice />
      <button className="btn" onClick={onAccounts}>
        <UserRound size={14} /> Cuentas
      </button>
      <button className="icon-btn" aria-label={light ? "Usar tema oscuro" : "Usar tema claro"} title={light ? "Usar tema oscuro" : "Usar tema claro"} onClick={onTheme}>
        {light ? <Moon size={15} /> : <Sun size={15} />}
      </button>
      <button className="icon-btn" aria-label="¿Qué puedo hacer aquí?" title="¿Qué puedo hacer aquí?" onClick={onTour}>
        <CircleHelp size={15} />
      </button>
      <button className="icon-btn" aria-label="Acerca de KronoGit" title="Acerca de KronoGit" onClick={onAbout}>
        <Info size={15} />
      </button>
    </header>
  );
}
