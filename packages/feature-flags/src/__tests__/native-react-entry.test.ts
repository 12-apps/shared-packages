import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * `./react` under the `react-native` condition: same names as the web entry,
 * reaching neither the web page nor a browser global, and drawing only pieces
 * of `@12-apps/ui` that have a native build. What it renders is
 * `page.native.test.tsx`'s, in the native lane.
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

/** The names an index exports, types included. */
function exportedNames(path: string): string[] {
  return [...code(path).matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)]
    .flatMap((match) => (match[1] ?? "").split(","))
    .map((name) => name.trim().replace(/^type\s+/, ""))
    .filter((name) => name !== "")
    .sort();
}

/** Whether a `@12-apps/ui` specifier declares the `react-native` condition. */
function hasNativeBuild(piece: string): boolean {
  const ui = JSON.parse(read("../ui/package.json")) as { exports: Record<string, object> };
  return "react-native" in (ui.exports[piece.replace("@12-apps/ui", ".")] ?? {});
}

const BROWSER_GLOBAL = /\b(window|document|sessionStorage|localStorage|history|location|navigator)\b/;
const RAW_HTML = /<(?:div|span|p|h\d|ul|li|table|form|input|button|section|nav|header|label)\b/;

describe("the native ./react entry", () => {
  const reached = closure("src/react/index.native.ts");

  it("exports every name the web entry exports, types included, and nothing more", () => {
    const names = exportedNames("src/react/index.native.ts");
    expect(names).toContain("createWebFeatureFlags");
    expect(names).toEqual(exportedNames("src/react/index.ts"));
  });

  it("reaches the native page, and never the web index, factory or page", () => {
    expect(reached.files).toContain("src/react/page.native.tsx");
    for (const web of ["index.ts", "create-feature-flags.tsx", "page.tsx"]) {
      expect(reached.files).not.toContain(`src/react/${web}`);
    }
  });

  it("draws no HTML element and reads no browser global", () => {
    const offenders = reached.files.filter((f) => RAW_HTML.test(code(f)) || BROWSER_GLOBAL.test(code(f)));
    expect(offenders).toEqual([]);
  });

  it("the guard bites: the web page draws HTML", () => {
    expect(RAW_HTML.test(code("src/react/page.tsx"))).toBe(true);
  });

  it("imports only React and ui pieces that declare a native build", () => {
    const pieces = reached.bare.filter((spec) => spec !== "react");
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.filter((piece) => !hasNativeBuild(piece))).toEqual([]);
  });

  it("is declared first on ./react, the web build staying the default", () => {
    const pkg = JSON.parse(read("package.json")) as { exports: Record<string, object> };
    expect(Object.entries(pkg.exports["./react"] ?? {})).toEqual([
      ["react-native", "./src/react/index.native.ts"],
      ["default", "./src/react/index.ts"],
    ]);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
