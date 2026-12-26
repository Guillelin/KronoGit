import { ArrowUpCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { desktop, hostGet } from "../../container";
import { newerRelease, type Release } from "../../domain/version";

const RELEASES = "https://api.github.com/repos/Guillelin/KronoGit/releases?per_page=20";
const EVERY = 6 * 60 * 60 * 1000;

/** La versión publicada más nueva que la instalada, o `null` si no la hay. */
export const checkUpdate = () =>
  Promise.all([desktop.version(), hostGet("", RELEASES)]).then(([current, body]) => newerRelease(JSON.parse(body) as Release[], current));

/** Botón que aparece cuando hay una versión de KronoGit más nueva que la instalada. */
export function UpdateNotice() {
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    const check = () =>
      checkUpdate()
        .then(setTag)
        .catch(() => {}); // Sin conexión o sin cupo en la API: se reintenta en la siguiente vuelta.
    void check();
    const timer = setInterval(check, EVERY);
    return () => clearInterval(timer);
  }, []);
  if (!tag) return null;
  return (
    <button className="btn slide-in border-accent text-accent" title="Abrir la página de descarga" onClick={() => desktop.openRelease(tag).catch(alert)}>
      <ArrowUpCircle size={14} className="update-bounce" /> KronoGit {tag.replace(/^v/, "")} disponible
    </button>
  );
}
