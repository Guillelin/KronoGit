import { expect, test } from "vitest";
import { changedRange, toSplitRows } from "./diff";
import type { DiffLine } from "./git";

const lines = (text: string) => text.split(",").map((t) => ({ kind: t[0], text: t.slice(1) }) as DiffLine);
const show = (text: string) => toSplitRows(lines(text)).map(([a, b]) => `${a?.text ?? ""}|${b?.text ?? ""}`);

test("empareja cada bloque borrado con el que lo sustituye", () => {
  expect(show(" a,-b,-c,+B, d,+e")).toEqual(["a|a", "b|B", "c|", "d|d", "|e"]);
});

test("no mezcla dos bloques seguidos", () => {
  expect(show("-a,+A,+B,-c,+C")).toEqual(["a|A", "|B", "c|C"]);
});

test("marca solo el tramo que cambia dentro de la línea", () => {
  expect(changedRange("const a = 1;", "const a = 42;")).toEqual([10, 11, 12]);
  expect(changedRange("abc", "abc")).toEqual([3, 3, 3]);
  expect(changedRange("aa", "aaa")).toEqual([2, 2, 3]);
});
