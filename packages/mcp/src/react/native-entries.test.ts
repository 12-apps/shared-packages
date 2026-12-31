import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * What `./react` reaches in a phone app (FUT-7313): the web's own source, with
 * the `.native` file of a twin in its place, drawn only with what `@12-apps/ui`
 * has on both renderers.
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
    const next = [".native.ts", ".native.tsx", ".ts", ".tsx", "/index.ts"].map((end) => stem + end).find((path) => existsSync(path));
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

describe("what the react entry of a phone app reaches", () => {
  const { files, packages } = closure(join(root, "src/react/index.ts"));
  const reached = [...files].map((file) => relative(root, file));

  it("names a build of its own, with the web's types", () => {
    const target = entries["./react"];
    expect(target?.["react-native"]).toEqual({ types: target?.types, default: "./dist/native/react/index.js" });
  });

  it("answers with the device's twin, never the web's", () => {
    expect(reached).toContain("src/react/device.native.ts");
    expect(reached).not.toContain("src/react/device.ts");
  });

  it("draws every screen, and reaches nothing a device has not", () => {
    expect(reached).toEqual(expect.arrayContaining(["src/react/ai-landing.tsx", "src/react/ai-status-board.tsx", "src/react/ai-flow-steps.tsx"]));
    expect([...packages].filter((name) => WEB_ONLY.test(name))).toEqual([]);
  });
});
