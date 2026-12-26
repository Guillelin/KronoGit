export interface Release {
  tag_name: string;
  draft: boolean;
}

const parts = (v: string) => v.replace(/^v/, "").split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);

/** `a` es posterior a `b`, comparando mayor.menor.parche. */
export function isNewer(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/** La versión publicada más alta si supera a `current`; los borradores no cuentan. */
export function newerRelease(releases: Release[], current: string): string | null {
  const best = releases.filter((r) => !r.draft).reduce<string | null>((top, r) => (!top || isNewer(r.tag_name, top) ? r.tag_name : top), null);
  return best && isNewer(best, current) ? best : null;
}

/** Siguiente versión menor a partir de la etiqueta tipo `v1.2.3` más alta, o `v0.1.0` si no hay. */
export function nextVersion(tags: string[]) {
  const versions = tags.filter((t) => /^v?\d+\.\d+\.\d+$/.test(t));
  if (!versions.length) return "v0.1.0";
  const top = versions.reduce((a, b) => (isNewer(b, a) ? b : a));
  const [major, minor] = parts(top);
  return `${top.startsWith("v") ? "v" : ""}${major}.${minor + 1}.0`;
}
