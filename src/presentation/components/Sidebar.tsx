import { Archive, ArchiveRestore, ArrowRightLeft, Cloud, Download, Folder, FolderPlus, GitBranch, Plus, Tag, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { desktop } from "../../container";
import type { NamedRef, Refs } from "../../domain/git";

interface Props {
  repos: string[];
  active: string | null;
  refs: Refs | null;
  branch: string | null;
  busy: boolean;
  autoStash: boolean;
  onAutoStash(on: boolean): void;
  onOpen(): void;
  onClone(): void;
  onSelectRepo(path: string): void;
  onForgetRepo(path: string): void;
  onSelectCommit(oid: string): void;
  onSwitch(name: string, remote: boolean): void;
  onStashPop(oid: string): void;
  onNewTag(): void;
}

function Section({ title, count, open, actions, children }: { title: string; count: number; open?: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="relative">
      <details open={open}>
        <summary className="cursor-pointer px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink">
          {title} <span className="ml-1 tabular-nums opacity-70">{count}</span>
        </summary>
        <ul className="pb-2">{children}</ul>
      </details>
      {/* Fuera de <summary>: no admite controles interactivos anidados. */}
      {actions && <div className="absolute top-0.5 right-2 flex">{actions}</div>}
    </div>
  );
}

function Item({ icon: Icon, label, title, current, onClick, onDoubleClick, onContextMenu, action }: { icon: LucideIcon; label: string; title?: string; current?: boolean; onClick(): void; onDoubleClick?(): void; onContextMenu?(e: React.MouseEvent): void; action?: ReactNode }) {
  return (
    <li className="group relative">
      <button className="row h-7 pr-8" aria-current={current} title={title ?? label} onClick={onClick} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu}>
        <Icon size={13} className={`shrink-0 ${current ? "text-accent" : "text-muted"}`} />
        <span className="truncate">{label}</span>
      </button>
      <div className="absolute top-0.5 right-2 opacity-60 group-focus-within:opacity-100 group-hover:opacity-100">{action}</div>
    </li>
  );
}

export function Sidebar(p: Props) {
  const branches = (list: NamedRef[], remote: boolean, icon: LucideIcon) =>
    list.map((b) => {
      const current = !remote && b.name === p.branch;
      const change = () => !p.busy && !current && p.onSwitch(b.name, remote);
      return (
        <Item
          key={b.name}
          icon={icon}
          label={b.name}
          current={current}
          onClick={() => p.onSelectCommit(b.oid)}
          onDoubleClick={change}
          action={
            !current && (
              <button className="icon-btn bg-raised" disabled={p.busy} aria-label={`Cambiar a ${b.name}`} title="Cambiar a esta rama" onClick={change}>
                <ArrowRightLeft size={13} />
              </button>
            )
          }
        />
      );
    });

  return (
    <nav className="min-h-24 flex-1 overflow-y-auto py-1" aria-label="Repositorio">
      <Section
        title="Repositorios"
        count={p.repos.length}
        open
        actions={
          <>
            <button className="icon-btn" disabled={p.busy} aria-label="Abrir repositorio" title="Abrir carpeta" onClick={p.onOpen}>
              <FolderPlus size={14} />
            </button>
            <button className="icon-btn" disabled={p.busy} aria-label="Clonar repositorio" title="Clonar" onClick={p.onClone}>
              <Download size={14} />
            </button>
          </>
        }
      >
        {p.repos.map((path) => (
          <Item
            key={path}
            icon={Folder}
            label={path.split(/[\\/]/).pop()!}
            title={path}
            current={path === p.active}
            onClick={() => !p.busy && p.onSelectRepo(path)}
            onContextMenu={(e) => {
              e.preventDefault();
              desktop.menu([desktop.revealItem(path)]);
            }}
            action={
              <button className="icon-btn bg-raised" disabled={p.busy} aria-label={`Quitar ${path} de la lista`} title="Quitar de la lista (no borra archivos)" onClick={() => p.onForgetRepo(path)}>
                <X size={13} />
              </button>
            }
          />
        ))}
      </Section>
      {p.refs && (
        <>
          <Section title="Ramas" count={p.refs.local.length} open>
            {branches(p.refs.local, false, GitBranch)}
            <li>
              <label className="flex items-center gap-2 px-3 py-1 text-[12px] text-muted" title="Guarda tus cambios antes de cambiar de rama y los recupera después">
                <input type="checkbox" className="accent-accent" checked={p.autoStash} onChange={(e) => p.onAutoStash(e.target.checked)} />
                Auto-stash al cambiar de rama
              </label>
            </li>
          </Section>
          <Section title="Remotas" count={p.refs.remote.length}>
            {branches(p.refs.remote, true, Cloud)}
          </Section>
          <Section
            title="Tags"
            count={p.refs.tags.length}
            actions={
              <button className="icon-btn" disabled={p.busy} aria-label="Nueva etiqueta" title="Nueva etiqueta (versión)" onClick={p.onNewTag}>
                <Plus size={14} />
              </button>
            }
          >
            {p.refs.tags.map((t) => (
              <Item key={t.name} icon={Tag} label={t.name} onClick={() => p.onSelectCommit(t.oid)} />
            ))}
          </Section>
          <Section title="Stashes" count={p.refs.stashes.length} open={p.refs.stashes.length > 0}>
            {p.refs.stashes.map((s) => (
              <Item
                key={s.oid}
                icon={Archive}
                label={s.name}
                onClick={() => p.onSelectCommit(s.oid)}
                action={
                  <button className="icon-btn bg-raised" disabled={p.busy} aria-label={`Recuperar ${s.name}`} title="Recuperar estos cambios y quitar el stash" onClick={() => p.onStashPop(s.oid)}>
                    <ArchiveRestore size={13} />
                  </button>
                }
              />
            ))}
          </Section>
        </>
      )}
    </nav>
  );
}
