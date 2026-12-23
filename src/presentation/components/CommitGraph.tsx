import { useEffect, useRef, useState } from "react";
import type { RunStatus } from "../../domain/hosting";
import type { CommitInfo, Edge, Graph, RefLabel } from "../../domain/git";
import { StatusIcon } from "./StatusIcon";

const ROW = 30;
const LANE = 14;
// shortcut: los carriles a partir del 20 se recortan; añadir scroll horizontal si hay repos así de anchos.
const MAX_LANES = 20;
const OVERSCAN = 10;
const COLORS = 8;

const x = (lane: number) => LANE / 2 + 4 + lane * LANE;
const color = (n: number) => `var(--graph-${n % COLORS})`;

function edgePath({ from, to }: Edge, y1: number, y2: number) {
  const mid = (y1 + y2) / 2;
  return from === to ? `M${x(from)} ${y1}V${y2}` : `M${x(from)} ${y1}C${x(from)} ${mid} ${x(to)} ${mid} ${x(to)} ${y2}`;
}

function Lanes({ commit, width }: { commit: CommitInfo; width: number }) {
  return (
    <svg width={width} height={ROW} className="shrink-0" aria-hidden>
      <g fill="none" strokeWidth={2}>
        {commit.top.map((e, i) => (
          <path key={`t${i}`} d={edgePath(e, 0, ROW / 2)} stroke={color(e.color)} />
        ))}
        {commit.bottom.map((e, i) => (
          <path key={`b${i}`} d={edgePath(e, ROW / 2, ROW)} stroke={color(e.color)} />
        ))}
      </g>
      {commit.refs.some((r) => r.kind === "head") && (
        <circle className="head-pulse" cx={x(commit.lane)} cy={ROW / 2} r={5} fill="none" stroke={color(commit.color)} strokeWidth={1.5} />
      )}
      <circle cx={x(commit.lane)} cy={ROW / 2} r={4.5} fill={color(commit.color)} stroke="var(--color-bg)" strokeWidth={1.5} />
    </svg>
  );
}

const labelStyle: Record<RefLabel["kind"], string> = {
  head: "bg-accent text-bg font-semibold",
  local: "bg-accent/15 text-accent",
  remote: "bg-raised text-muted",
  tag: "bg-warn/15 text-warn",
};
const labelTitle = { head: "Posición actual", local: "Rama local", remote: "Rama remota", tag: "Tag" };

const dates = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

interface Props {
  graph: Graph;
  changes: number;
  /** `null` = cambios sin guardar. */
  selected: string | null;
  statuses: Map<string, RunStatus>;
  onSelect(oid: string | null): void;
  onMore(): void;
}

export function CommitGraph({ graph, changes, selected, statuses, onSelect, onMore }: Props) {
  const { commits, hasMore } = graph;
  const list = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0);

  // Al elegir una rama o tag en la barra lateral, trae su commit a la vista.
  useEffect(() => {
    const index = commits.findIndex((c) => c.oid === selected);
    const el = list.current;
    if (index < 0 || !el) return;
    const y = index * ROW;
    if (y < el.scrollTop || y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y - el.clientHeight / 2;
  }, [selected]);

  const first = Math.max(0, Math.floor(scroll / ROW) - OVERSCAN);
  const visible = commits.slice(first, first + Math.ceil(window.innerHeight / ROW) + 2 * OVERSCAN);
  const lanes = commits.reduce((max, c) => Math.max(max, c.lane, ...c.top.map((e) => e.from), ...c.bottom.map((e) => e.to)), 0) + 1;
  const width = x(Math.min(lanes, MAX_LANES) - 1) + LANE / 2 + 4;

  return (
    <main className="@container flex min-w-80 flex-1 flex-col" aria-label="Historial">
      <button className="row h-9 shrink-0 border-b border-line" aria-current={selected === null} onClick={() => onSelect(null)}>
        <span className={`size-2 rounded-full ${changes ? "bg-warn" : "bg-line"}`} />
        {changes ? `Cambios sin guardar (${changes})` : "Sin cambios locales"}
      </button>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto" onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
        {commits.length === 0 && <p className="empty">Aún no hay commits en este repositorio.</p>}
        <div style={{ paddingTop: first * ROW, height: commits.length * ROW }}>
          {visible.map((c) => {
            const status = statuses.get(c.oid);
            return (
              <button key={c.oid} className="row !gap-3 !pl-1" style={{ height: ROW }} aria-current={c.oid === selected} onClick={() => onSelect(c.oid)}>
                <Lanes commit={c} width={width} />
                {c.refs.length > 0 && (
                  <span className="flex max-w-[45%] min-w-12 gap-1 overflow-hidden">
                    {c.refs.map((r) => (
                      <span key={r.kind + r.name} title={`${labelTitle[r.kind]}: ${r.name}`} className={`max-w-40 truncate rounded px-1.5 text-[11px] leading-[18px] ${labelStyle[r.kind]}`}>
                        {r.name}
                      </span>
                    ))}
                  </span>
                )}
                <span className="min-w-24 flex-1 truncate">{c.summary}</span>
                {status && <StatusIcon status={status} />}
                <span className="hidden w-28 shrink-0 truncate text-muted @xl:block">{c.author}</span>
                <span className="hidden w-32 shrink-0 truncate text-right text-[12px] text-muted tabular-nums @md:block">{dates.format(c.time * 1000)}</span>
              </button>
            );
          })}
        </div>
        {hasMore && (
          <button className="btn m-3" onClick={onMore}>
            Cargar más commits
          </button>
        )}
      </div>
    </main>
  );
}
