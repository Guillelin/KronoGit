import { expect, test } from "vitest";
import { toSplitRows } from "./diff";
import type { DiffLine } from "./git";

const lines = (text: string) => text.split(",").map((t) => ({ kind: t[0], text: t.slice(1) }) as DiffLine);
const show = (text: string) => toSplitRows(lines(text)).map(([a, b]) => `${a?.text ?? ""}|${b?.text ?? ""}`);

test("empareja cada bloque borrado con el que lo sustituye", () => {
  expect(show(" a,-b,-c,+B, d,+e")).toEqual(["a|a", "b|B", "c|", "d|d", "|e"]);
});

test("no mezcla dos bloques seguidos", () => {
  expect(show("-a,+A,+B,-c,+C")).toEqual(["a|A", "|B", "c|C"]);
});
