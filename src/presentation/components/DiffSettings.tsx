import { Check, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStored } from "../../application/useStored";

export interface DiffPrefs {
  split: boolean;
  words: boolean;
  wrap: boolean;
}

/** Preferencias de la comparación, compartidas por el panel y la ventana aparte. */
export function useDiffPrefs() {
  // «diff.prefs» sustituye a «splitPanel», que la versión anterior guardaba en `false` sin que el usuario lo eligiera.
  return useStored<DiffPrefs>("diff.prefs", { split: true, words: true, wrap: true });
}

// Barras que imitan líneas de código en las vistas previas.
const bar = (tone: "ok" | "bad" | "muted", width: string, extra = "") => (
  <span className={`pv-bar block h-1.5 rounded-full ${tone === "ok" ? "bg-ok/70" : tone === "bad" ? "bg-bad/70" : "bg-muted/40"} ${extra}`} style={{ width }} />
);

const previews: Record<keyof DiffPrefs, [on: ReactNode, off: ReactNode]> = {
  split: [
    <span className="grid w-full grid-cols-2 gap-1.5">
      <span className="space-y-1 rounded bg-bad/10 p-1.5">
        {bar("muted", "80%")}
        {bar("bad", "65%")}
        {bar("muted", "70%")}
      </span>
      <span className="space-y-1 rounded bg-ok/10 p-1.5">
        {bar("muted", "80%")}
        {bar("ok", "90%")}
        {bar("muted", "70%")}
      </span>
    </span>,
    <span className="w-full space-y-1 rounded bg-raised/60 p-1.5">
      {bar("muted", "55%")}
      {bar("bad", "45%")}
      {bar("ok", "60%")}
      {bar("muted", "50%")}
    </span>,
  ],
  words: [
    <span className="w-full space-y-1.5 rounded bg-raised/60 p-1.5">
      <span className="flex gap-1">
        {bar("muted", "30%")}
        <span className="pv-pulse block h-1.5 w-[22%] rounded-full bg-bad" />
        {bar("muted", "25%")}
      </span>
      <span className="flex gap-1">
        {bar("muted", "30%")}
        <span className="pv-pulse block h-1.5 w-[32%] rounded-full bg-ok" />
        {bar("muted", "25%")}
      </span>
    </span>,
    <span className="w-full space-y-1.5 rounded bg-raised/60 p-1.5">
      {bar("bad", "85%", "opacity-60")}
      {bar("ok", "95%", "opacity-60")}
    </span>,
  ],
  wrap: [
    <span className="w-full space-y-1 rounded bg-raised/60 p-1.5">
      {bar("ok", "100%")}
      {bar("ok", "45%", "ml-3")}
      {bar("muted", "70%")}
    </span>,
    <span className="w-full overflow-hidden rounded bg-raised/60 p-1.5">
      <span className="pv-scroll block w-[160%] space-y-1">
        {bar("ok", "100%")}
        {bar("muted", "45%")}
      </span>
    </span>,
  ],
};

const questions: [key: keyof DiffPrefs, title: string, on: string, off: string][] = [
  ["split", "¿Cómo quieres comparar?", "Lado a lado", "Una columna"],
  ["words", "¿Marcar la palabra exacta que cambió?", "Sí, resáltala", "No, solo la línea"],
  ["wrap", "Las líneas muy largas…", "Se ajustan", "Se desplazan"],
];

function Choice({ name, label, checked, preview, onPick }: { name: string; label: string; checked: boolean; preview: ReactNode; onPick(): void }) {
  return (
    <label
      className={`pv-card group flex cursor-pointer flex-col gap-2 rounded-lg border p-2 transition-colors ${checked ? "pv-on border-accent bg-accent/10" : "border-line hover:border-muted"}`}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onPick} />
      <span className="flex h-12 items-center">{preview}</span>
      <span className="flex items-center justify-between text-[12px]">
        {label}
        {checked && <Check size={13} className="pv-check text-accent" />}
      </span>
    </label>
  );
}

/** Botón y panel para elegir cómo se ve la comparación. */
export function DiffSettings({ prefs, onChange }: { prefs: DiffPrefs; onChange(prefs: DiffPrefs): void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), setOpen(false));
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    // Captura: que Esc cierre este panel antes que la vista expandida.
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button className="btn" title="Cómo ver la comparación" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={14} /> Vista
      </button>
      {open && (
        <div role="dialog" aria-label="Cómo ver la comparación" className="slide-in absolute top-full right-0 z-30 mt-2 w-80 space-y-4 rounded-xl border border-line bg-panel p-4 shadow-2xl">
          {questions.map(([key, title, on, off], i) => (
            <fieldset key={key} className="pv-step space-y-2" style={{ animationDelay: `${i * 60}ms` }}>
              <legend className="mb-2 text-[12px] font-medium text-muted">{title}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Choice name={key} label={on} checked={prefs[key]} preview={previews[key][0]} onPick={() => onChange({ ...prefs, [key]: true })} />
                <Choice name={key} label={off} checked={!prefs[key]} preview={previews[key][1]} onPick={() => onChange({ ...prefs, [key]: false })} />
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
