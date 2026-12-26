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

/** Tramo que cambia entre dos líneas emparejadas: `[inicio, fin en a, fin en b]`.
 * shortcut: solo prefijo y sufijo comunes, marca un único tramo; usar un diff por palabras si hay varios cambios por línea. */
export function changedRange(a: string, b: string): [start: number, endA: number, endB: number] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return [start, endA, endB];
}
