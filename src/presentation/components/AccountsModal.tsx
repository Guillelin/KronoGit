import { LogIn, LogOut, UserRound, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { credentials, github } from "../../container";
import { parseAzureRemote } from "../../domain/azureRemote";
import { useStored } from "../../application/useStored";
import { Modal } from "./Modal";

interface ModalProps {
  /** Remoto del repositorio abierto, para proponer su organización o servidor. */
  remoteUrl: string | null;
  onClose(): void;
  onChanged(): void;
}

function Section({ title, error, children }: { title: string; error: string; children: ReactNode }) {
  return (
    <section className="space-y-2" aria-label={title}>
      <h3 className="text-[12px] font-medium text-muted">{title}</h3>
      {children}
      {error && (
        <p role="alert" className="max-h-28 overflow-auto break-words whitespace-pre-wrap text-bad select-text">
          {error}
        </p>
      )}
    </section>
  );
}

function Account({ name, active, note, children }: { name: string; active: boolean; note?: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-md border border-line bg-bg px-3 py-2">
      <UserRound size={15} className={`shrink-0 ${active ? "text-ok" : "text-muted"}`} />
      <span className="min-w-0">
        <span className="block truncate font-medium select-text">{name}</span>
        {note && <span className="block text-[12px] text-muted">{note}</span>}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-1">{children}</span>
    </li>
  );
}

function GitHubAccounts({ onChanged }: { onChanged(): void }) {
  const [accounts, setAccounts] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<"login" | "logout" | null>(null);
  const [error, setError] = useState("");

  const load = () => github.accounts().then(setAccounts, (e) => setError(String(e)));
  useEffect(() => void load(), []);

  async function change(kind: "login" | "logout", action: Promise<void>) {
    setBusy(kind);
    setError("");
    try {
      await action;
      onChanged();
    } catch (e) {
      setError(String(e));
    }
    await load();
    setBusy(null);
  }

  return (
    <Section title="GitHub" error={error}>
      {!accounts && !error && <p className="text-muted">Comprobando…</p>}
      <ul className="space-y-2">
        {accounts?.map((name) => (
          <Account key={name} name={name} active note="Sesión guardada">
            <button className="btn" disabled={!!busy} aria-label={`Cerrar sesión de ${name}`} onClick={() => change("logout", github.logout(name))}>
              <LogOut size={13} /> Cerrar sesión
            </button>
          </Account>
        ))}
      </ul>
      <button className="btn w-full" disabled={!!busy} onClick={() => change("login", github.login())}>
        <LogIn size={13} />
        {busy === "login" ? "Continúa en la ventana de inicio de sesión…" : accounts?.length ? "Añadir otra cuenta" : "Iniciar sesión en GitHub"}
      </button>
    </Section>
  );
}

function HostAccount({ name, url, onChanged, onForget }: { name: string; url: string; onChanged(): void; onForget(): void }) {
  const [active, setActive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => credentials.exists(url).then(setActive, (e) => setError(String(e)));
  useEffect(() => void load(), [url]);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await (active ? credentials.logout(url) : credentials.login(url));
      onChanged();
    } catch (e) {
      setError(String(e));
    }
    await load();
    setBusy(false);
  }

  const note = active === null ? "Comprobando…" : busy && !active ? "Continúa en la ventana de inicio de sesión…" : active ? "Sesión guardada" : "Sin sesión";
  return (
    <>
      <Account name={name} active={!!active} note={error && active === null ? "No se pudo comprobar" : note}>
        <button className="btn" disabled={busy || active === null} aria-label={`${active ? "Cerrar" : "Iniciar"} sesión en ${name}`} onClick={toggle}>
          {active ? <LogOut size={13} /> : <LogIn size={13} />}
          {active ? "Cerrar sesión" : "Iniciar sesión"}
        </button>
        <button className="icon-btn" disabled={busy} aria-label={`Quitar ${name} de la lista`} title="Quitar de la lista (no cierra la sesión)" onClick={onForget}>
          <X size={13} />
        </button>
      </Account>
      {error && (
        <li role="alert" className="max-h-28 overflow-auto break-words whitespace-pre-wrap text-bad select-text">
          {error}
        </li>
      )}
    </>
  );
}

interface HostProps {
  title: string;
  storageKey: string;
  initial: string[];
  suggested: string | null;
  placeholder: string;
  /** Busca nombres con sesión ya guardada en el equipo. */
  discover?(): Promise<string[]>;
  toUrl(name: string): string;
  /** Convierte lo escrito (también una URL pegada) en el nombre a guardar. */
  parse(text: string): string;
  onChanged(): void;
}

/** Azure DevOps y GitLab: GCM no sabe listar sus sesiones, así que se recuerdan los nombres. */
function HostAccounts({ title, storageKey, initial, suggested, placeholder, discover, toUrl, parse, onChanged }: HostProps) {
  const [names, setNames] = useStored<string[]>(storageKey, initial);
  const [text, setText] = useState(suggested && !names.includes(suggested) ? suggested : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Al subir, las filas vuelven a comprobar su sesión.
  const [version, setVersion] = useState(0);
  const name = parse(text);
  const add = (found: string[]) => setNames((list) => [...new Set([...list, ...found])]);

  useEffect(() => void discover?.().then(add), []);

  async function login() {
    setBusy(true);
    setError("");
    try {
      await credentials.login(toUrl(name));
      add([name]);
      setText("");
      setVersion((v) => v + 1);
      onChanged();
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  }

  return (
    <Section title={title} error={error}>
      <ul className="space-y-2">
        {names.map((n) => (
          <HostAccount key={`${n} ${version}`} name={n} url={toUrl(n)} onChanged={onChanged} onForget={() => setNames((list) => list.filter((x) => x !== n))} />
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name && !busy) void login();
        }}
      >
        <input className="field" aria-label={placeholder} placeholder={placeholder} disabled={busy} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary h-auto" disabled={!name || busy}>
          <LogIn size={13} /> Iniciar sesión
        </button>
      </form>
      {busy && <p className="text-[12px] text-muted">Continúa en la ventana de inicio de sesión. Puede tardar unos segundos en aparecer.</p>}
    </Section>
  );
}

const hostOf = (text: string) => text.trim().replace(/^https?:\/\//i, "").replace(/^[^@/]*@/, "").split("/")[0].toLowerCase();

function parseOrg(text: string) {
  const url = text.trim();
  return (
    parseAzureRemote(url)?.[0] ??
    url.match(/dev\.azure\.com\/([^/]+)/i)?.[1] ??
    url.match(/([^/@.]+)\.visualstudio\.com/i)?.[1] ??
    (/^[\w-]+$/.test(url) ? url : "")
  );
}

export function AccountsModal({ remoteUrl, onClose, onChanged }: ModalProps) {
  const remoteHost = remoteUrl && /^https:/i.test(remoteUrl) ? hostOf(remoteUrl) : "";
  return (
    <Modal title="Cuentas" onClose={onClose}>
      <div className="space-y-5">
        <GitHubAccounts onChanged={onChanged} />
        <HostAccounts
          title="Azure DevOps"
          storageKey="azureOrgs"
          initial={[]}
          suggested={remoteUrl && (parseAzureRemote(remoteUrl)?.[0] ?? null)}
          placeholder="Organización o URL del repositorio"
          discover={credentials.azureOrgs}
          toUrl={(org) => `https://dev.azure.com/${org}`}
          parse={parseOrg}
          onChanged={onChanged}
        />
        <HostAccounts
          title="GitLab"
          storageKey="gitlabHosts"
          initial={["gitlab.com"]}
          suggested={remoteHost.includes("gitlab") ? remoteHost : null}
          placeholder="Otro servidor, p. ej. gitlab.empresa.com"
          toUrl={(host) => `https://${host}`}
          parse={(text) => (/^[\w-]+(\.[\w-]+)+(:\d+)?$/.test(hostOf(text)) ? hostOf(text) : "")}
          onChanged={onChanged}
        />
        <p className="text-[12px] text-muted">
          Las sesiones las guarda Git en tu equipo y las comparten todos tus programas de Git: cerrarlas aquí las cierra también en ellos.
        </p>
      </div>
    </Modal>
  );
}
