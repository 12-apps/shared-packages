import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * What the entries a phone app imports reach (FUT-7313): one source for both
 * platforms, which draws only with what `@12-apps/ui` has on both renderers.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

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
    if (!next) throw new Error(`${relative(root, file)} imports ${spec}, which is no file`);
    closure(next, files, packages);
  }
  return { files, packages };
}

interface Target {
  "react-native"?: { types: string; default: string };
  types: string;
  default: string;
}
const { exports: entries } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { exports: Record<string, Target> };
/* eslint-enable test-flakiness/no-unmocked-fs */

const WEB_ONLY = /^(@mui\/|@emotion\/|react-dom|next(\/|$)|node:|@12-apps\/ui\/mui(\/|$))/;

describe("what the entries of a phone app reach", () => {
  it.each([
    [".", "src/index.ts", "src/guided-section.tsx"],
    ["./manifest/web", "src/manifest/web.tsx", "src/guided-section.tsx"],
    ["./schemas", "src/schemas.ts", "src/schemas.ts"],
    ["./manifest", "src/manifest/index.ts", "src/manifest/index.ts"],
  ])("%s names a react-native build, and reaches nothing a device has not", (entry, source, reached) => {
    const target = entries[entry];
    expect(target?.["react-native"]).toEqual({ types: target?.types, default: target?.default });
    const { files, packages } = closure(join(root, source));
    expect([...files].map((file) => relative(root, file))).toContain(reached);
    expect([...packages].filter((name) => WEB_ONLY.test(name))).toEqual([]);
  });
});
