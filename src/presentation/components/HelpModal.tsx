import { useState } from "react";
import { GitFlow } from "./GitFlow";
import { Modal } from "./Modal";
import { Tour } from "./Tour";

const TABS = { app: "La aplicación", git: "Buenas prácticas" };

export function HelpModal({ onClose }: { onClose(): void }) {
  const [tab, setTab] = useState<keyof typeof TABS>("app");
  return (
    <Modal title="Ayuda" onClose={onClose} width="w-[clamp(440px,calc((90vh-320px)*1.7),min(70vw,1100px))]">
      <div className="text-[clamp(13px,1.7vmin,18px)]">
      <div className="mb-3 flex border-b border-line">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => (
          <button key={t} aria-pressed={tab === t} className="border-b-2 border-transparent px-3 py-1.5 text-muted hover:text-ink aria-pressed:border-accent aria-pressed:text-ink" onClick={() => setTab(t)}>
            {TABS[t]}
          </button>
        ))}
      </div>
      {tab === "app" ? <Tour /> : <GitFlow />}
      </div>
    </Modal>
  );
}
