import type { DiffLine } from "./git";

export type SplitRow = [before: DiffLine | null, after: DiffLine | null];

/** Empareja las líneas de un hunk para verlas lado a lado: cada bloque borrado frente al que lo sustituye. */
export function toSplitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) rows.push([removed[i] ?? null, added[i] ?? null]);
    removed = [];
    added = [];
  };
  for (const line of lines) {
    if (line.kind === "-") {
      // Un borrado tras un añadido empieza otro bloque.
      if (added.length) flush();
      removed.push(line);
    } else if (line.kind === "+") {
      added.push(line);
    } else {
      flush();
      rows.push([line, line]);
    }
  }
  flush();
  return rows;
}
