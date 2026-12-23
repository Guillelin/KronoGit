import { useRef } from "react";

interface Props {
  label: string;
  /** `x` separa columnas; `y`, filas. */
  axis: "x" | "y";
  /** Panel vecino cuyo tamaño controla. */
  target: "previous" | "next";
  initial: number;
  min: number;
  onSize(size: number): void;
}

const KEY_STEP = 24;

/** Separador arrastrable. También con flechas; doble clic restaura el tamaño inicial. */
export function Splitter({ label, axis, target, initial, min, onSize }: Props) {
  const drag = useRef<{ from: number; size: number } | null>(null);
  const x = axis === "x";
  const sign = target === "previous" ? 1 : -1;
  // Se mide el panel real: la ventana puede haberlo encogido respecto al tamaño guardado.
  const measure = (el: HTMLElement) => {
    const box = (target === "previous" ? el.previousElementSibling : el.nextElementSibling)!.getBoundingClientRect();
    return x ? box.width : box.height;
  };
  const resize = (size: number) => onSize(Math.max(min, Math.round(size)));

  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={x ? "vertical" : "horizontal"}
      tabIndex={0}
      title="Arrastra para cambiar el tamaño; doble clic para restaurar"
      className={`splitter ${x ? "splitter-x" : "splitter-y"}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { from: x ? e.clientX : e.clientY, size: measure(e.currentTarget) };
      }}
      onPointerMove={(e) => {
        if (drag.current) resize(drag.current.size + sign * ((x ? e.clientX : e.clientY) - drag.current.from));
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={() => onSize(initial)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: x ? -1 : 0, ArrowRight: x ? 1 : 0, ArrowUp: x ? 0 : -1, ArrowDown: x ? 0 : 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        resize(measure(e.currentTarget) + sign * step * KEY_STEP);
      }}
    />
  );
}
