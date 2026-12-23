import { useEffect, useState } from "react";
import { desktop } from "../../container";
import { Mascot } from "./Mascot";
import { Modal } from "./Modal";

export function AboutModal({ onClose }: { onClose(): void }) {
  const [version, setVersion] = useState("");
  useEffect(() => void desktop.version().then(setVersion), []);
  return (
    <Modal title="Acerca de KronoGit" onClose={onClose}>
      <div className="flex items-center gap-4">
        <Mascot mood="happy" size={88} />
        <div className="space-y-1 select-text">
          <p className="text-[15px] font-semibold">
            KronoGit <span className="font-normal text-muted">{version}</span>
          </p>
          <p>Cliente de Git de escritorio 100% local.</p>
          <p className="text-muted">Autor: Guillermo Díaz Lucero</p>
        </div>
      </div>
    </Modal>
  );
}
