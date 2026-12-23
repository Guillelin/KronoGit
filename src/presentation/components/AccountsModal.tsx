import { ChevronRight, LogIn, LogOut, UserRound, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { azureRepos, credentials, github } from "../../container";
import { useLoad } from "../../application/useLoad";
import { parseAzureRemote } from "../../domain/azureRemote";
import { useStored } from "../../application/useStored";
import { Modal } from "./Modal";

interface ModalProps {
  /** Remoto del repositorio abierto, para proponer su organización o servidor. */
  remoteUrl: string | null;
  onClose(): void;
  onChanged(): void;
  onClone(url: string): void;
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
  toUrl(name: string): string;
  /** Convierte lo escrito (también una URL pegada) en el nombre a guardar. */
  parse(text: string): string;
  onChanged(): void;
}

function AzureRepos({ org, onClone }: { org: string; onClone(url: string): void }) {
  const [repos, error] = useLoad(() => azureRepos(org), org);
  if (error) return <p className="px-3 py-1 break-words text-bad select-text">No se pudieron listar: {error}</p>;
  if (!repos) return <p className="px-3 py-1 text-muted">Cargando…</p>;
  if (!repos.length) return <p className="px-3 py-1 text-muted">No tienes repositorios aquí.</p>;
  return (
    <ul className="max-h-60 overflow-y-auto pb-1">
      {repos.map((r, i) => (
        <li key={r.url}>
          {r.project !== repos[i - 1]?.project && <p className="px-3 pt-2 text-[12px] font-medium text-muted">{r.project}</p>}
          <div className="flex items-center gap-2 py-0.5 pr-2 pl-6">
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <button className="btn" aria-label={`Clonar ${r.name}`} onClick={() => onClone(r.url)}>
              Clonar
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

const azureUrl = (org: string) => `https://dev.azure.com/${org}`;

/** Una sola sesión a la vista: Git guarda una credencial por organización, pero se cierran todas juntas. */
function AzureAccounts({ suggested, onChanged, onClone }: { suggested: string | null; onChanged(): void; onClone(url: string): void }) {
  const [names, setNames] = useStored<string[]>("azureOrgs", []);
  const [active, setActive] = useState<Record<string, boolean> | null>(null);
  const [text, setText] = useState(suggested && !names.includes(suggested) ? suggested : "");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const name = parseOrg(text);
  const connected = names.filter((n) => active?.[n]);

  async function check(list: string[]) {
    const entries = await Promise.all(list.map(async (n) => [n, await credentials.exists(azureUrl(n))] as const));
    setActive(Object.fromEntries(entries));
  }

  async function attempt(action: () => Promise<string[]>) {
    setBusy(true);
    setError("");
    try {
      const list = await action();
      setNames(list);
      await check(list);
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  }

  useEffect(() => void attempt(async () => [...new Set([...names, ...(await credentials.azureOrgs())])].sort()), []);

  // Se detiene en el primer fallo, para no encadenar ventanas si el usuario cancela.
  const login = (orgs: string[]) =>
    attempt(async () => {
      const list = [...new Set([...names, ...orgs])].sort();
      try {
        for (const org of orgs) await credentials.login(azureUrl(org));
      } catch (e) {
        setNames(list);
        await check(list);
        throw e;
      }
      setText("");
      onChanged();
      return list;
    });

  const logoutAll = () =>
    attempt(async () => {
      for (const org of connected) await credentials.logout(azureUrl(org));
      setConfirming(false);
      setOpen(null);
      onChanged();
      return names;
    });

  return (
    <Section title="Azure DevOps" error={error}>
      {!active && !error && <p className="text-muted">Comprobando…</p>}
      {active && !connected.length && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void login(names.length ? names : [name]);
          }}
        >
          {!names.length && <input className="field" aria-label="Organización de Azure DevOps" placeholder="Tu organización o la URL de un repositorio" disabled={busy} value={text} onChange={(e) => setText(e.target.value)} />}
          <button className="btn btn-primary w-full" disabled={busy || (!names.length && !name)}>
            <LogIn size={13} /> {busy ? "Continúa en la ventana de inicio de sesión…" : "Iniciar sesión en Azure DevOps"}
          </button>
        </form>
      )}
      {connected.length > 0 && (
        <>
          <div className="flex items-center gap-2">
            <p className="flex-1">
              Conectado a {connected.length} {connected.length === 1 ? "organización" : "organizaciones"}
            </p>
            <button className="btn" disabled={busy} onClick={() => (confirming ? void logoutAll() : setConfirming(true))}>
              <LogOut size={13} /> {confirming ? "Confirmar: cerrar todas" : "Cerrar sesión"}
            </button>
          </div>
          <ul className="space-y-2">
            {names.map((org) => (
              <li key={org} className="rounded-md border border-line bg-bg">
                <div className="flex items-center gap-1 pr-2">
                  {active![org] ? (
                    <button className="row py-2" aria-expanded={open === org} onClick={() => setOpen(open === org ? null : org)}>
                      <ChevronRight size={14} className={`shrink-0 text-muted ${open === org ? "rotate-90" : ""}`} />
                      <span className="truncate font-medium">{org}</span>
                    </button>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate px-3 py-2 text-muted">{org} · sin sesión</span>
                      <button className="btn" disabled={busy} onClick={() => login([org])}>
                        Conectar
                      </button>
                      <button className="icon-btn" disabled={busy} aria-label={`Quitar ${org} de la lista`} title="Quitar de la lista" onClick={() => setNames((list) => list.filter((x) => x !== org))}>
                        <X size={13} />
                      </button>
                    </>
                  )}
                </div>
                {open === org && active![org] && <AzureRepos org={org} onClone={onClone} />}
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name && !busy) void login([name]);
            }}
          >
            <input className="field" aria-label="Añadir organización" placeholder="Añadir organización o URL" disabled={busy} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn h-auto" disabled={!name || busy}>
              <LogIn size={13} /> Conectar
            </button>
          </form>
        </>
      )}
    </Section>
  );
}

/** GitLab: GCM no sabe listar sus sesiones, así que se recuerdan los nombres. */
function HostAccounts({ title, storageKey, initial, suggested, placeholder, toUrl, parse, onChanged }: HostProps) {
  const [names, setNames] = useStored<string[]>(storageKey, initial);
  const [text, setText] = useState(suggested && !names.includes(suggested) ? suggested : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Al subir, las filas vuelven a comprobar su sesión.
  const [version, setVersion] = useState(0);
  const name = parse(text);
  const add = (found: string[]) => setNames((list) => [...new Set([...list, ...found])]);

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

export function AccountsModal({ remoteUrl, onClose, onChanged, onClone }: ModalProps) {
  const remoteHost = remoteUrl && /^https:/i.test(remoteUrl) ? hostOf(remoteUrl) : "";
  return (
    <Modal title="Cuentas" onClose={onClose}>
      <div className="space-y-5">
        <GitHubAccounts onChanged={onChanged} />
        <AzureAccounts suggested={remoteUrl && (parseAzureRemote(remoteUrl)?.[0] ?? null)} onChanged={onChanged} onClone={onClone} />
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
