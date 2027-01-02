/**
 * What the package gives a React Native app (FUT-9322): the four entries
 * resolve under the `react-native` condition, to the same names the web gets,
 * and behind none of them is there a web component library, a router, a browser
 * renderer or a browser global. Read from the sources, as Metro would:
 * the `.native` twin first.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "../../..");

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed sources and never write: the assertion IS about what is on disk. */

const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const FROM = /(?:\bfrom|^import)\s+["']([^"']+)["']/;
const ENDS = [".native.tsx", ".native.ts", ".ts", ".tsx", "/index.ts"];

interface Reached {
  files: Set<string>;
  bare: Set<string>;
}

/** Every module reached at run time from `file`, and every package it imports by value. */
function valueClosure(file: string, reached: Reached = { files: new Set(), bare: new Set() }): Reached {
  if (reached.files.has(file)) return reached;
  reached.files.add(file);
  const text = readFileSync(file, "utf8");
  for (const [statement] of text.matchAll(/^(?:import\s+["'][^"']+["']|(?:import|export)\b[^;]*?\bfrom\s+["'][^"']+["'])/gms)) {
    if (TYPE_ONLY.test(statement)) continue;
    const spec = FROM.exec(statement)?.[1] ?? "";
    if (!spec.startsWith(".")) {
      reached.bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ENDS.map((end) => stem + end).find((path) => existsSync(path));
    expect(next, `${spec} of ${relative(pkgRoot, file)}`).toBeDefined();
    valueClosure(next as string, reached);
  }
  return reached;
}

const packageJson = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
  exports: Record<string, string | Record<string, string>>;
};
const code = (path: string): string => readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

describe.each(["./react", "./react/pt-BR", "./react/en-US", "./manifest/web"])("%s in a React Native app", (entry) => {
  const target = packageJson.exports[entry] as Record<string, string>;
  const { files, bare } = valueClosure(join(pkgRoot, target["react-native"] as string));

  it("is an entry of its own condition, over the same file the web reads: the same names", () => {
    expect(Object.keys(target)[0]).toBe("react-native");
    expect(target["react-native"]).toBe(target.default);
  });

  it("imports no web component library, no router and no browser renderer", () => {
    const refused = /^(?:@mui\/|@emotion\/|react-dom|react-router)/;
    expect([...bare].filter((spec) => refused.test(spec))).toEqual([]);
  });

  it("names no browser global", () => {
    // `window` is also this package's word for a schedule's window: the page's own is told by what it is asked.
    const page = /(?<![.\w])(?:document|localStorage|sessionStorage|navigator|location|history)\s*[.[]/;
    const pageWindow = /\b(?:typeof|globalThis\s*\.)\s*window\b|(?<![.\w])window\.(?:add|remove|dispatch|match|inner|outer|scroll|location|history|document|navigator|open\(|request|visual|device)/;
    const browser = { test: (text: string): boolean => page.test(text) || pageWindow.test(text) };
    expect([...files].filter((path) => browser.test(code(path))).map((path) => relative(pkgRoot, path))).toEqual([]);
  });
});

describe("the surface a device gets", () => {
  it.each(["src/react/index.ts", "src/manifest/web.ts"])("%s reaches the list, and the device's half of every twin", (entry) => {
    const files = [...valueClosure(join(pkgRoot, entry)).files].map((path) => relative(pkgRoot, path));
    expect(files).toContain("src/react/discounts-screen.tsx");
    expect(files).toEqual(
      expect.arrayContaining(["scroll-area.native.tsx", "form-pieces.native.tsx", "reward-parts.native.ts"].map((name) => `src/react/${name}`)),
    );
    for (const web of ["scroll-area.tsx", "form-pieces.tsx", "reward-parts.ts"]) expect(files).not.toContain(`src/react/${web}`);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
