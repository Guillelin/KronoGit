import { StepControls, useSteps } from "./Steps";

type Box = [left: number, top: number, width: number, height: number];

// Zonas del esquema, en % de su tamaño. Siguen la disposición de App: si cambia, hay que actualizarlas.
const STEPS: { title: string; text: string; box: Box; menu?: boolean }[] = [
  { title: "Abre tu carpeta", text: "Con el botón de carpeta, arriba a la izquierda. Si el proyecto está en internet, usa el de al lado para clonarlo.", box: [1, 14, 24, 9] },
  { title: "Guarda tus cambios", text: "Abajo a la izquierda: marca los archivos, escribe qué hiciste y pulsa Commit.", box: [1, 62, 24, 36] },
  { title: "Mira el historial", text: "En el centro están todas las versiones. Pulsa una para ver qué cambió.", box: [27, 14, 40, 84] },
  { title: "Revisa las diferencias", text: "A la derecha ves lo que cambió en cada archivo.", box: [69, 14, 30, 84] },
  { title: "Comparte con tu equipo", text: "Sincronizar, arriba, baja lo de los demás y sube lo tuyo.", box: [62, 2, 17, 9] },
  { title: "Desde tus carpetas", text: "Actívalo en el botón ⓘ (Añadir al menú). Después, clic derecho sobre un archivo para guardar o recuperar versiones.", box: [39, 45, 32, 20], menu: true },
];

const place = ([left, top, width, height]: Box) => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

/** Recorrido animado: señala en un esquema de la ventana dónde se hace cada cosa. */
export function Tour() {
  const steps = useSteps(STEPS.length, 5);
  const { index, playing } = steps;
  const step = STEPS[index];

  return (
    <section className="@container w-full space-y-3 text-left" aria-label="Qué puedes hacer">
      <div className="relative aspect-16/10 w-full overflow-hidden rounded-lg border border-line bg-bg text-[2.3cqw] text-muted" aria-hidden>
        <div className="absolute inset-x-0 top-0 h-[13%] border-b border-line bg-panel" />
        <div className="absolute top-[4%] left-[63%] flex h-[5%] w-[15%] items-center justify-center rounded bg-accent text-bg">Sincronizar</div>
        <div className="absolute top-[4%] right-[3%] flex gap-1">ⓘ</div>
        <div className="absolute top-[13%] bottom-0 left-0 w-[26%] border-r border-line bg-panel" />
        <div className="absolute top-[16%] left-[3%]">Repositorios 📂 ⤓</div>
        {[27, 34, 41].map((top) => (
          <div key={top} className="absolute left-[4%] h-[3%] w-[17%] rounded bg-raised" style={{ top: `${top}%` }} />
        ))}
        <div className="absolute top-[68%] left-[4%] h-[3%] w-[18%] rounded bg-raised" />
        <div className="absolute top-[77%] left-[3%] h-[9%] w-[20%] rounded border border-line" />
        <div className="absolute top-[89%] left-[3%] flex h-[6%] w-[20%] items-center justify-center rounded bg-raised">Commit</div>
        {[20, 32, 44, 56, 68, 80].map((top, i) => (
          <div key={top} className="absolute left-[30%] flex w-[34%] items-center gap-2" style={{ top: `${top}%` }}>
            <span className="size-2 rounded-full" style={{ background: `var(--graph-${i % 3})` }} />
            <span className="h-1.5 flex-1 rounded bg-raised" />
          </div>
        ))}
        <div className="absolute top-[13%] right-0 bottom-0 w-[32%] border-l border-line bg-panel" />
        {["ok", "bad", "ok", "ok"].map((color, i) => (
          <div key={i} className={`absolute left-[71%] h-[4%] w-[25%] rounded ${color === "ok" ? "bg-ok/30" : "bg-bad/30"}`} style={{ top: `${22 + i * 8}%` }} />
        ))}
        {step.menu && (
          <div className="slide-in absolute inset-0 bg-black/60">
            <div className="absolute top-[30%] left-[38%] w-[34%] space-y-1 rounded-md border border-line bg-raised p-2 text-ink">
              <p>📄 Informe.docx</p>
              <p className="border-t border-line pt-1">Abrir</p>
              <p className="pt-1">KronoGit - Guardar versión</p>
              <p>KronoGit - Ver versiones</p>
            </div>
          </div>
        )}
        <div className="tour-focus absolute rounded-md border-2 border-accent bg-accent/15" style={place(step.box)} />
      </div>
      <div className="min-h-14" aria-live={playing ? "off" : "polite"}>
        <p className="text-[1.1em] font-semibold">
          {index + 1}. {step.title}
        </p>
        <p className="text-muted">{step.text}</p>
      </div>
      <StepControls titles={STEPS.map((s) => s.title)} steps={steps} />
    </section>
  );
}
