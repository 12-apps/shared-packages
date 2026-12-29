import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * FUT-7929: the DataViews core reaches no web-only package. Walks the import
 * graph the way Metro resolves it (a `.native` twin first) from the native
 * barrel and from every core file the ticket lists, type-only imports included
 * (a declaration that names `@mui` breaks a native consumer's type check as
 * surely as a value import breaks its bundle). A `.tsx` whose `.native.tsx`
 * sibling exists must never be reached: Metro would take the sibling, so the
 * web file in the closure means the walk (or an explicit path) went wrong.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, "../../../..");
const WEB_ONLY = /^(@mui\/|@emotion\/|react-dom(\/|$))/;
const EXTENSIONS = [".native.tsx", ".native.ts", ".tsx", ".ts", "/index.native.ts", "/index.native.tsx", "/index.ts", "/index.tsx"];
/*
 * The claim is about the real source on disk: a mocked fs would only assert what
 * this file put in it. Every fs call goes through these two helpers (the
 * precedent: `src/tokens/__tests__/density-overrides.eager-imports.test.ts`).
 */
function onDisk(file: string): boolean {
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the real tree is the subject
  return existsSync(file);
}

function readSource(file: string): string {
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the real tree is the subject
  return readFileSync(file, "utf8");
}

const IMPORT = /(?:import|export)\s[^"']*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function resolveRelative(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  if (/\.(tsx?|json)$/.test(spec) && onDisk(base)) return base;
  const hit = EXTENSIONS.map((ext) => base + ext).find((file) => onDisk(file));
  return hit ?? null;
}

/** The `.native` twin of a web file, when it has one. */
function nativeSibling(file: string): string | null {
  if (/\.native\.tsx?$/.test(file)) return null;
  const twin = file.replace(/\.(tsx?)$/, ".native.$1");
  return twin !== file && onDisk(twin) ? twin : null;
}

/** The core files FUT-7929 makes neutral, beside the native barrel. */
const CORE_FILES = [
  "data-views-core.native.ts",
  "data-views-copy.ts",
  "data-views-copy-context.tsx",
  "data-views-dirty.ts",
  "data-views-drag.core.tsx",
  "data-views-drag.metrics.ts",
  "data-views-filter.ts",
  "data-views-pinned.ts",
  "data-views-preview.ts",
  "data-views-quick-types.ts",
  "data-views-row-detail.ts",
  "data-views-selection.ts",
  "data-views-selection-extra.ts",
  "data-views-server-query.ts",
  "data-views-types.ts",
  "data-views-types.base.ts",
  "data-views-url-echo.ts",
  "data-views-view-mutations.ts",
  "data-views-writers.ts",
  "data-views-range-types.ts",
  "data-views-wire.ts",
  "use-data-views-state.core.ts",
  "use-saved-views-controller.ts",
  "data-views-scopes.core.ts",
  "data-views-scope-picks.core.ts",
  "data-views-columns.core.ts",
  "data-views-grid-helpers.core.ts",
  "save-view-payload.ts",
  "base-list-card.base.ts",
  "base-list-card-disclosure.ts",
  "list-card-rails.core.ts",
  "list-card-cells.core.ts",
  "list-card-tracks.ts",
  "list-card-breaks.ts",
];

/** Every web-only import, and every web file with a native twin, in `entry`'s closure. */
function webOnlyImports(entry: string): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    const twin = nativeSibling(file);
    if (twin) found.push(`${relative(SRC, file)} -> has ${relative(SRC, twin)}`);
    for (const match of readSource(file).matchAll(IMPORT)) {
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
  it.each(CORE_FILES)("%s reaches no MUI, Emotion, react-dom or web twin", (file) => {
    expect(webOnlyImports(join(HERE, "..", file))).toEqual([]);
  });

  it("resolves an extension-less import to the .native.tsx sibling", () => {
    const from = join(HERE, "../data-views-core.native.ts");
    expect(resolveRelative(from, "./data-views-drag")).toBe(join(HERE, "../data-views-drag.native.tsx"));
  });

  it("flags a web file that has a native twin when the walk reaches it", () => {
    expect(webOnlyImports(join(HERE, "../data-views-drag.tsx"))).toContain(
      "components/data-display/DataViews/data-views-drag.tsx -> has components/data-display/DataViews/data-views-drag.native.tsx",
    );
  });

  it("catches the web renderer (the walk is not vacuous)", () => {
    expect(webOnlyImports(join(HERE, "../data-views-scopes.tsx")).length).toBeGreaterThan(0);
  });
});
