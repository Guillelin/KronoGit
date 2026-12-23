import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function Modal({ title, onClose, children, width = "w-[440px]" }: { title: string; onClose(): void; children: ReactNode; width?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className={`m-auto max-h-[90vh] ${width} overflow-y-auto rounded-xl border border-line bg-panel p-5 text-ink shadow-2xl backdrop:bg-black/60`}
    >
      <header className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <button className="icon-btn" aria-label="Cerrar" onClick={onClose}>
          <X size={15} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
