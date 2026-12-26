import { expect, test } from "vitest";
import { isNewer, newerRelease, nextVersion } from "./version";

test("compara versiones número a número", () => {
  expect(isNewer("v0.10.0", "0.9.9")).toBe(true);
  expect(isNewer("v0.2.0", "0.2.0")).toBe(false);
  expect(isNewer("0.2.0", "0.2.1")).toBe(false);
});

test("avisa solo de una versión publicada mayor que la instalada", () => {
  const r = (tag_name: string, draft = false) => ({ tag_name, draft });
  expect(newerRelease([r("v0.2.0"), r("v0.3.0")], "0.2.0")).toBe("v0.3.0");
  expect(newerRelease([r("v0.3.0", true), r("v0.2.0")], "0.2.0")).toBe(null);
  expect(newerRelease([], "0.2.0")).toBe(null);
});

test("sugiere la siguiente versión menor", () => {
  expect(nextVersion(["v0.2.0", "v0.10.1", "beta"])).toBe("v0.11.0");
  expect(nextVersion(["1.4.2"])).toBe("1.5.0");
  expect(nextVersion([])).toBe("v0.1.0");
});
