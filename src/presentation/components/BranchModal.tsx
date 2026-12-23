import { Check, Cloud, GitBranch } from "lucide-react";
import { useState } from "react";
import type { Refs } from "../../domain/git";
import { Modal } from "./Modal";

interface Props {
  refs: Refs;
  branch: string | null;
  autoStash: boolean;
  onAutoStash(on: boolean): void;
  onSwitch(name: string, remote: boolean): void;
  onClose(): void;
}

export function BranchModal({ refs, branch, autoStash, onAutoStash, onSwitch, onClose }: Props) {
  const [filter, setFilter] = useState("");
  const local = new Set(refs.local.map((b) => b.name));
  const branches = [
    ...refs.local.map((b) => ({ name: b.name, remote: false })),
    // Las remotas que ya tienen rama local sobran: cambiar a ellas lleva a la local.
    ...refs.remote.filter((b) => !local.has(b.name.slice(b.name.indexOf("/") + 1))).map((b) => ({ name: b.name, remote: true })),
  ].filter((b) => b.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <Modal title="Cambiar de rama" onClose={onClose}>
      <div className="space-y-3">
        <input className="field" autoFocus aria-label="Buscar rama" placeholder="Buscar rama…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="max-h-80 overflow-y-auto rounded-md border border-line py-1">
          {branches.map(({ name, remote }) => {
            const current = !remote && name === branch;
            const Icon = remote ? Cloud : GitBranch;
            return (
              <li key={`${remote}${name}`}>
                <button className="row h-8" aria-current={current} disabled={current} title={name} onClick={() => onSwitch(name, remote)}>
                  <Icon size={13} className={`shrink-0 ${current ? "text-accent" : "text-muted"}`} />
                  <span className="truncate">{name}</span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted">{current ? <Check size={13} aria-label="Rama actual" /> : remote && "remota"}</span>
                </button>
              </li>
            );
          })}
          {!branches.length && <li className="px-3 py-1.5 text-muted">Ninguna rama coincide.</li>}
        </ul>
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" className="accent-accent" checked={autoStash} onChange={(e) => onAutoStash(e.target.checked)} />
          Llevar mis cambios sin guardar a la otra rama (auto-stash)
        </label>
      </div>
    </Modal>
  );
}
