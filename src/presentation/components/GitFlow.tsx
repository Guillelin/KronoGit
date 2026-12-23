import { Mascot, type Mood } from "./Mascot";
import { StepControls, useSteps } from "./Steps";

interface Step {
  title: string;
  text: string;
  tip: string;
  mood: Mood;
  /** Rama que aparece: nombre, altura y color del grafo. */
  lane: [name: string, y: number, color: number];
  lines: [path: string, color: number][];
  dots: [x: number, y: number, color: number, tag?: string][];
}

const STEPS: Step[] = [
  {
    title: "main: lo que ya está publicado",
    text: "Es la versión que usa la gente. Siempre debe funcionar.",
    tip: "No trabajes directamente aquí.",
    mood: "idle",
    lane: ["main", 25, 0],
    lines: [["M80 25H350", 0]],
    dots: [[80, 25, 0, "v1.0"]],
  },
  {
    title: "develop: donde se junta lo nuevo",
    text: "Sale de main. Aquí se reúne el trabajo de todo el equipo antes de publicarlo.",
    tip: "Sincroniza antes de empezar a trabajar.",
    mood: "idle",
    lane: ["develop", 130, 1],
    lines: [["M80 25C95 25 90 130 105 130H350", 1]],
    dots: [
      [105, 130, 1],
      [130, 130, 1],
    ],
  },
  {
    title: "feature/: una rama por tarea",
    text: "Cada idea o tarea va en su propia rama, que sale de develop. Si algo sale mal, lo demás no se entera.",
    tip: "Commits pequeños que expliquen qué y para qué: «Agrega filtro por fecha», no «cambios».",
    mood: "working",
    lane: ["feature/", 170, 4],
    lines: [["M130 130C148 130 142 170 160 170H185", 4]],
    dots: [
      [160, 170, 4],
      [185, 170, 4],
    ],
  },
  {
    title: "Terminaste: vuelve a develop",
    text: "Abre un pull request para que alguien revise, y luego se fusiona en develop.",
    tip: "Pull requests pequeños se revisan antes y mejor. Borra la rama al terminar.",
    mood: "happy",
    lane: ["", 0, 0],
    lines: [["M185 170C200 170 195 130 210 130", 4]],
    dots: [[210, 130, 1]],
  },
  {
    title: "release/: preparar la entrega",
    text: "Sale de develop para los últimos arreglos. Al publicar, se fusiona en main y también en develop.",
    tip: "Etiqueta cada publicación (v1.1) para poder volver a ella.",
    mood: "happy",
    lane: ["release/", 95, 2],
    lines: [
      ["M210 130C225 130 218 95 232 95H250", 2],
      ["M250 95C267 95 258 25 275 25", 2],
      ["M250 95C265 95 260 130 275 130", 2],
    ],
    dots: [
      [240, 95, 2],
      [275, 25, 0, "v1.1"],
      [275, 130, 1],
    ],
  },
  {
    title: "hotfix/: ¡urgente!",
    text: "Un error en producción se arregla en una rama que sale de main y vuelve a main y a develop.",
    tip: "Solo el arreglo, nada más. Y nunca subas contraseñas ni claves.",
    mood: "sad",
    lane: ["hotfix/", 60, 3],
    lines: [
      ["M275 25C290 25 282 60 295 60H310", 3],
      ["M310 60C324 60 316 25 332 25", 3],
      ["M310 60C330 60 318 130 340 130", 3],
    ],
    dots: [
      [300, 60, 3],
      [332, 25, 0, "v1.1.1"],
      [340, 130, 1],
    ],
  },
];

const color = (n: number) => `var(--graph-${n})`;

/** GitFlow explicado con un grafo que se dibuja paso a paso. */
export function GitFlow() {
  const steps = useSteps(STEPS.length, 7);
  const step = STEPS[steps.index];

  return (
    <section className="space-y-3" aria-label="Buenas prácticas con GitFlow">
      <svg viewBox="0 0 360 188" className="w-full rounded-lg border border-line bg-bg" aria-hidden>
        {STEPS.slice(0, steps.index + 1).map((s, i) => (
          <g key={s.title} opacity={i === steps.index ? 1 : 0.55}>
            {s.lane[0] && (
              <text x={8} y={s.lane[1] + 3} fontSize={10} fill={color(s.lane[2])}>
                {s.lane[0]}
              </text>
            )}
            {s.lines.map(([d, c]) => (
              <path key={d} d={d} pathLength={1} fill="none" stroke={color(c)} strokeWidth={2.5} className="flow-line" />
            ))}
            {s.dots.map(([x, y, c, tag]) => (
              <g key={`${x} ${y}`} className="flow-dot">
                <circle cx={x} cy={y} r={5} fill={color(c)} />
                {tag && (
                  <text x={x} y={y - 10} fontSize={9} textAnchor="middle" className="fill-muted">
                    {tag}
                  </text>
                )}
              </g>
            ))}
          </g>
        ))}
      </svg>
      <div className="flex min-h-32 items-start gap-3" aria-live={steps.playing ? "off" : "polite"}>
        <Mascot mood={step.mood} size={52} />
        <div key={step.title} className="slide-in min-w-0 flex-1 space-y-1">
          <p className="text-[1.1em] font-semibold">{step.title}</p>
          <p>{step.text}</p>
          <p className="rounded-md bg-raised px-2 py-1">💡 {step.tip}</p>
        </div>
      </div>
      <StepControls titles={STEPS.map((s) => s.title)} steps={steps} />
    </section>
  );
}
