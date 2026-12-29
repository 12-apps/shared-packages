import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * The entries a phone app imports reach no web screen (FUT-7308), type imports
 * included: this package ships its source, so an app's own type check reads
 * every file an entry names, and a web screen does not type-check there.
 */
const src = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/* eslint-disable test-flakiness/no-unmocked-fs -- the package's own committed
   sources are the subject; nothing is written. */

/** Every file reached from `file` through relative imports, and every package named. */
function closure(file: string, files = new Set<string>(), packages = new Set<string>()) {
  if (files.has(file)) return { files, packages };
  files.add(file);
  const code = readFileSync(file, "utf8");
  for (const [, spec = ""] of code.matchAll(/(?:^(?:import|export|\}).*?\bfrom\s+|\bimport\(\s*|^import\s+)["']([^"']+)["']/gm)) {
    if (!spec.startsWith(".")) {
      packages.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = [".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => stem + end).find((path) => existsSync(path));
    if (!next) throw new Error(`${relative(src, file)} imports ${spec}, which is no file`);
    closure(next, files, packages);
  }
  return { files, packages };
}

function reach(entry: string) {
  const { files, packages } = closure(join(src, entry));
  return { files: [...files].map((file) => relative(src, file)), packages: [...packages] };
}
/* eslint-enable test-flakiness/no-unmocked-fs */

describe("what the entries of a phone app reach", () => {
  it("./react/session draws nothing: its own hooks, and React", () => {
    const { files, packages } = reach("react/session.ts");
    expect(files).toContain("react/session-auth.tsx");
    expect(files.filter((file) => /^react\/(screens|pages|settings|access|account-deletion)\//.test(file))).toEqual([]);
    expect(packages).toEqual(["react"]);
  });

  it("the root takes the words of the screens and never a component", () => {
    const { files } = reach("index.ts");
    expect(files).toContain("react/pages/copy.ts");
    expect(files.filter((file) => file.endsWith(".tsx"))).toEqual([]);
  });
});
