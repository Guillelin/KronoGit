import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { desktop } from "../../container";
import { Mascot } from "./Mascot";
import { Modal } from "./Modal";
import { checkUpdate } from "./UpdateNotice";

export function AboutModal({ onClose }: { onClose(): void }) {
  const [version, setVersion] = useState("");
  const [menu, setMenu] = useState("");
  const [update, setUpdate] = useState<{ state: "idle" | "checking" | "current" | "found" | "error"; text?: string }>({ state: "idle" });
  const check = () => {
    setUpdate({ state: "checking" });
    checkUpdate().then(
      (tag) => setUpdate(tag ? { state: "found", text: tag } : { state: "current" }),
      (e) => setUpdate({ state: "error", text: String(e) }),
    );
  };
  useEffect(() => void desktop.version().then(setVersion), []);
  const setContextMenu = (enabled: boolean) => {
    if (enabled) localStorage.removeItem("menuOff");
    else localStorage.setItem("menuOff", "1");
    return desktop.setContextMenu(enabled).then(
      () => setMenu(enabled ? "Añadido al menú del clic derecho." : "Quitado del menú."),
      (e) => setMenu(String(e)),
    );
  };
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
      <div className="mt-4 space-y-2 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" disabled={update.state === "checking"} onClick={check}>
            <RefreshCw size={14} className={update.state === "checking" ? "animate-spin" : ""} />
            {update.state === "checking" ? "Buscando…" : "Buscar actualizaciones"}
          </button>
          {update.state === "found" && (
            <button className="btn btn-primary slide-in" onClick={() => desktop.openRelease(update.text!).catch(alert)}>
              Descargar {update.text!.replace(/^v/, "")}
            </button>
          )}
        </div>
        <p role="status" className={update.state === "error" ? "text-bad" : "text-muted"}>
          {update.state === "current" && `Estás al día: ${version} es la última versión.`}
          {update.state === "found" && `Hay una versión nueva: ${update.text!.replace(/^v/, "")}.`}
          {update.state === "error" && `No se pudo comprobar: ${update.text}`}
        </p>
      </div>
      <div className="mt-4 space-y-2 border-t border-line pt-4">
        <p>Guarda y revisa versiones desde el clic derecho de tus carpetas.</p>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => setContextMenu(true)}>
            Añadir al menú
          </button>
          <button className="btn" onClick={() => setContextMenu(false)}>
            Quitar
          </button>
        </div>
        <p role="status" className="text-muted">
          {menu}
        </p>
      </div>
    </Modal>
  );
}
