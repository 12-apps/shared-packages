import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * FUT-7929: the DataViews core reaches no web-only package. Walks the import
 * graph the way Metro resolves it (a `.native` twin first) from the native
 * barrel, type-only imports included (a declaration that names `@mui` breaks a
 * native consumer's type check as surely as a value import breaks its bundle).
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, "../../../..");
const WEB_ONLY = /^(@mui\/|@emotion\/|react-dom(\/|$))/;
const EXTENSIONS = [".native.tsx", ".native.ts", ".tsx", ".ts", "/index.native.ts", "/index.native.tsx", "/index.ts", "/index.tsx"];
const IMPORT = /(?:import|export)\s[^"']*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function resolveRelative(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  if (/\.(tsx?|json)$/.test(spec) && existsSync(base)) return base;
  const hit = EXTENSIONS.map((ext) => base + ext).find((file) => existsSync(file));
  return hit ?? null;
}

/** Every web-only import in `entry`'s closure, as `file -> package`. */
function webOnlyImports(entry: string): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const spec = (match[1] ?? match[2]) as string;
      if (WEB_ONLY.test(spec)) found.push(`${relative(SRC, file)} -> ${spec}`);
      if (!spec.startsWith(".")) continue;
      const next = resolveRelative(file, spec);
      if (next) queue.push(next);
    }
  }
  return found;
}

describe("DataViews core import graph", () => {
  it("reaches no MUI, Emotion or react-dom from the native barrel", () => {
    expect(webOnlyImports(join(HERE, "../data-views-core.native.ts"))).toEqual([]);
  });

  it("catches the web renderer (the walk is not vacuous)", () => {
    expect(webOnlyImports(join(HERE, "../data-views-scopes.tsx")).length).toBeGreaterThan(0);
  });
});
