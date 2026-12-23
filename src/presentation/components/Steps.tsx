import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

/** Avance automático por pasos; no arranca solo si el sistema pide menos movimiento. */
export function useSteps(count: number, seconds: number) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setIndex((index + 1) % count), seconds * 1000);
    return () => clearTimeout(timer);
  }, [index, playing]);

  return { index, setIndex, playing, setPlaying };
}

export function StepControls({ titles, steps }: { titles: string[]; steps: ReturnType<typeof useSteps> }) {
  const { index, setIndex, playing, setPlaying } = steps;
  return (
    <div className="flex items-center justify-center gap-1">
      <button className="icon-btn" aria-label={playing ? "Pausar" : "Reproducir"} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={13} /> : <Play size={13} />}
      </button>
      {titles.map((title, i) => (
        <button
          key={title}
          className="icon-btn"
          aria-label={`Paso ${i + 1}: ${title}`}
          aria-current={i === index}
          onClick={() => {
            setIndex(i);
            setPlaying(false);
          }}
        >
          <span className={`size-2 rounded-full ${i === index ? "bg-accent" : "bg-line"}`} />
        </button>
      ))}
    </div>
  );
}
