import { expect, test } from "vitest";

// La regla de dependencias: las capas internas no conocen a las externas.
const load = (files: Record<string, unknown>) => Object.entries(files) as [string, string][];
const ts = load(import.meta.glob("./**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true })).filter(([f]) => !f.includes(".test."));
const rust = load(import.meta.glob("../src-tauri/src/**/*.rs", { query: "?raw", import: "default", eager: true }));

const violations = (files: [string, string][], layer: string, forbidden: RegExp) => {
  const inLayer = files.filter(([f]) => f.includes(layer));
  expect(inLayer.length).toBeGreaterThan(0);
  return inLayer.flatMap(([f, code]) => (code.match(forbidden) ? [`${f}: ${code.match(forbidden)![0]}`] : []));
};

test("frontend", () => {
  expect(violations(ts, "/domain/", /from "(?!\.\/)[^"]*"/)).toEqual([]);
  expect(violations(ts, "/application/", /from "[^"]*(infrastructure|presentation|container|@tauri-apps)[^"]*"/)).toEqual([]);
  expect(violations(ts, "/presentation/", /from "[^"]*(infrastructure|@tauri-apps)[^"]*"/)).toEqual([]);
  expect(violations(ts, "/infrastructure/", /from "[^"]*(presentation|container)[^"]*"/)).toEqual([]);
});

test("backend", () => {
  expect(violations(rust, "/domain/", /crate::(application|infrastructure|commands)|\b(git2|tauri|reqwest)::|std::process/)).toEqual([]);
  expect(violations(rust, "/application/", /crate::(infrastructure|commands)|\b(git2|tauri|reqwest)::|std::process/)).toEqual([]);
  expect(violations(rust, "/infrastructure/", /crate::commands/)).toEqual([]);
});
