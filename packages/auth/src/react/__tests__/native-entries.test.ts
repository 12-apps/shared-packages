import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * What the entries a phone app imports reach, as Metro bundles them: the native
 * half of each pair, and type imports with the rest. It is not an app's type
 * check, which may read the web halves too: that is the package's native type
 * check (`tsconfig.native.json`). The session and the root reach no screen
 * (FUT-7308), and the screens reach only what `@12-apps/ui` draws on both
 * renderers (FUT-9320).
 */
const src = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/* eslint-disable test-flakiness/no-unmocked-fs -- the package's own committed
   sources are the subject; nothing is written. */

/** Every file reached from `file` through relative imports, the native half where there is one, and every package named. */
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
    const next = [".native.ts", ".native.tsx", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => stem + end).find((file) => existsSync(file));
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

  it.each([
    ["./react", "react/index.ts", "react/account-deletion/pieces.tsx"],
    ["./manifest/web", "manifest/web.tsx", "react/settings/index.tsx"],
  ])("%s draws its screens with nothing a device has not", (_entry, file, screen) => {
    const { files, packages } = reach(file);
    expect(files).toContain(screen);
    const webOnly = /^(@mui\/|@emotion\/|react-dom|next(\/|$)|@12-apps\/ui\/mui(\/|$))/;
    expect(packages.filter((name) => webOnly.test(name))).toEqual([]);
  });
});
