import { Rocket, Tag } from "lucide-react";
import { useState } from "react";
import type { RepoStatus } from "../../domain/git";
import { nextVersion } from "../../domain/version";
import { Modal } from "./Modal";

interface Props {
  tags: string[];
  status: RepoStatus;
  onCreate(name: string, message: string, push: boolean): void;
  onClose(): void;
}

/** Crea una etiqueta (una versión) en el último commit y, si se quiere, la publica. */
export function TagModal({ tags, status, onCreate, onClose }: Props) {
  const [name, setName] = useState(() => nextVersion(tags));
  const [message, setMessage] = useState("");
  const [push, setPush] = useState(!!status.remote);
  const taken = tags.includes(name.trim());
  const ready = !!name.trim() && !taken;
  // La etiqueta sube su commit aunque la rama no se haya subido, pero la rama se quedaría atrás.
  const unpushed = push && (status.ahead > 0 || !status.upstream);

  return (
    <Modal title="Nueva versión" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onCreate(name.trim(), message, push);
        }}
      >
        <p className="text-muted">
          Marca el último commit{status.head && <span className="font-mono"> {status.head.slice(0, 7)}</span>} con un nombre de versión.
        </p>
        <label className="block space-y-1">
          <span className="text-[12px] text-muted">Versión</span>
          <input className="field font-mono" autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-invalid={taken} />
        </label>
        {taken && <p className="text-[12px] text-bad">Ya existe una etiqueta con ese nombre.</p>}
        <label className="block space-y-1">
          <span className="text-[12px] text-muted">Notas (opcional)</span>
          <textarea className="field block resize-none" rows={3} placeholder="Qué trae esta versión" value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 accent-accent" disabled={!status.remote} checked={push} onChange={(e) => setPush(e.target.checked)} />
          <span>
            Publicarla en <b>{status.remote ?? "el remoto"}</b>
            <span className="block text-[12px] text-muted">Si el repositorio tiene un workflow de releases por etiqueta, se pone en marcha y genera los instaladores.</span>
          </span>
        </label>
        {unpushed && <p className="text-[12px] text-warn">Tienes commits sin subir. Pulsa «Sincronizar» antes para que la rama y la versión coincidan en el remoto.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={!ready}>
            {push ? <Rocket size={14} /> : <Tag size={14} />} {push ? "Crear y publicar" : "Crear etiqueta"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
