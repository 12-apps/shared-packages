import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * `./react` is one source for the web and React Native: everything it reaches
 * draws only pieces of `@12-apps/ui` that have a native build, with no HTML,
 * browser global or platform branch. What it renders is `page-suite.tsx`'s, in
 * both lanes.
 */

/* eslint-disable test-flakiness/no-unmocked-fs -- these read committed sources
   and never write: the assertion IS about what is on disk, so a mocked
   filesystem would prove nothing. */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path: string): string => readFileSync(join(pkgRoot, path), "utf8");

/** The source without comments, so a docstring naming `window` does not count. */
function code(path: string): string {
  return read(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:'"`])\/\/.*$/gm, "$1");
}

/** Every module and every package reached from `path` through imports and re-exports. */
function closure(path: string, files = new Set<string>(), bare = new Set<string>()): { files: string[]; bare: string[] } {
  if (!files.has(path)) {
    files.add(path);
    for (const match of read(path).matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
      const spec = match[1] ?? "";
      const stem = join(dirname(path), spec);
      const next = [".ts", ".tsx", "/index.ts"].map((end) => stem + end);
      if (!spec.startsWith(".")) bare.add(spec);
      else closure(next.find((file) => existsSync(join(pkgRoot, file))) ?? stem, files, bare);
    }
  }
  return { files: [...files], bare: [...bare] };
}

/** Whether a `@12-apps/ui` specifier declares the `react-native` condition. */
function hasNativeBuild(piece: string): boolean {
  const ui = JSON.parse(read("../ui/package.json")) as { exports: Record<string, object> };
  return "react-native" in (ui.exports[piece.replace("@12-apps/ui", ".")] ?? {});
}

const BROWSER_GLOBAL = /\b(window|document|sessionStorage|localStorage|history|location|navigator)\b/;
const RAW_HTML = /<(?:div|span|p|h\d|ul|li|table|form|input|button|section|nav|header|label)\b/;

const PLATFORM_BRANCH = /\bPlatform\b|\bsx=|\bstyle=|\bclassName=/;

describe("the ./react entry on React Native", () => {
  const reached = closure("src/react/index.ts");

  it("is the web's own source under both conditions", () => {
    const pkg = JSON.parse(read("package.json")) as { exports: Record<string, object> };
    expect(Object.entries(pkg.exports["./react"] ?? {})).toEqual([
      ["react-native", "./src/react/index.ts"],
      ["default", "./src/react/index.ts"],
    ]);
    expect(reached.files).toContain("src/react/page.tsx");
    expect(reached.files.filter((file) => file.includes(".native."))).toEqual([]);
  });

  it("draws no HTML element, reads no browser global and never asks for the platform", () => {
    const banned = [RAW_HTML, BROWSER_GLOBAL, PLATFORM_BRANCH];
    const offenders = reached.files.filter((file) => banned.some((ban) => ban.test(code(file))));
    expect(offenders).toEqual([]);
  });

  it("the guard bites on each of them", () => {
    expect(RAW_HTML.test('<form onSubmit={submit}>')).toBe(true);
    expect(BROWSER_GLOBAL.test("window.location.href")).toBe(true);
    expect(PLATFORM_BRANCH.test('Platform.select({ web: 1 })')).toBe(true);
    expect(PLATFORM_BRANCH.test("<Box sx={{ p: 1 }}>")).toBe(true);
  });

  it("imports only React and ui pieces that declare a native build", () => {
    const pieces = reached.bare.filter((spec) => spec !== "react");
    expect(pieces).toContain("@12-apps/ui/layout/Panel");
    expect(pieces.filter((piece) => !hasNativeBuild(piece))).toEqual([]);
  });

  it("asks for ui 6.241.0 or later, whose Input answers Enter and the return key", () => {
    const pkg = JSON.parse(read("package.json")) as { peerDependencies: Record<string, string> };
    const [major, minor] = (pkg.peerDependencies["@12-apps/ui"] ?? "").replace(/^>=/, "").split(".").map(Number);
    expect(major).toBe(6);
    expect(minor).toBeGreaterThanOrEqual(241);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
