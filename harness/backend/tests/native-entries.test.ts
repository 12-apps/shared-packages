/* eslint-disable test-flakiness/no-unmocked-fs -- the installed tree IS the
   subject: every path read below is inside harness/backend/node_modules, i.e.
   inside the tarballs this harness was installed from. */
/**
 * The portable non-UI entries (FUT-6996) reach no web-only module in the
 * PUBLISHED tarballs, followed the way a consumer's multi-device gate follows
 * a closure: from the file the `react-native` condition names, through every
 * relative import inside the package and every `@12-apps/*` import across
 * tarballs, refusing a platform package, a browser global and an HTML element.
 *
 * A package's own unit test walks its SOURCE. This walks what ships: for a
 * compiled package (`app-shell`, `rbac`), the `dist` entry and the chunks tsup's
 * splitting put beside it, which is where a web-only module would arrive by
 * sharing a chunk with the entry, and nothing in the source shows that.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SCOPE = join(
  fileURLToPath(new URL("..", import.meta.url)),
  "node_modules",
);

/** The entries FUT-6996 promises a screen on every device may import, the app-shell (FUT-7154) and observability (FUT-7231) roots, the store-chain port (FUT-8315), and a route's error boundary and server list (FUT-7307). */
const ENTRIES = [
  "@12-apps/app-shell",
  "@12-apps/app-shell/api",
  "@12-apps/app-shell/react/server-data-views",
  "@12-apps/entitlements/react/plan-compare",
  "@12-apps/observability-frontend",
  "@12-apps/observability-frontend/react",
  "@12-apps/observability-frontend/report",
  "@12-apps/rbac/react/labels",
  "@12-apps/rbac/react/store-chain",
];

/**
 * Portable entries with ONE build for every platform (FUT-7782), so they carry no
 * `react-native` condition: what a native bundler resolves is their `default`.
 */
const SINGLE_BUILD_ENTRIES = ["@12-apps/media-player/youtube-url"];

/** Third-party packages a portable entry may reach: renderer-agnostic React only. */
const NEUTRAL = new Set(["react", "react/jsx-runtime"]);

/** A platform wherever it is met, as the consumer's gate defines it. */
const PLATFORM =
  /^(@mui\/|@emotion\/|react-dom(\/|$)|react-native(\/|$|-)|@react-native|@react-navigation\/|expo(\/|$|-)|@expo\/|next(\/|$)|react-router|@sentry\/|@maplibre\/|react-qr-code|@storybook\/)/;

/** The browser globals the consumer's gate refuses, read as a name (not a member) in the code. */
const DOM_GLOBAL =
  /(?<![\w$.])(document|window|navigator|localStorage|sessionStorage|location|history|getComputedStyle|matchMedia|ResizeObserver|MutationObserver|IntersectionObserver|DOMParser|Element|HTML\w*Element)(?![\w$])/;

/** An HTML element, as JSX or as the factory call it compiles to. */
const HTML_ELEMENT = /<([a-z][\w-]*)[\s>/]|\b_?jsxs?\(\s*["'][a-z]/;

type Json = Record<string, unknown>;

const pkgName = (spec: string): string =>
  spec
    .split("/")
    .slice(0, spec.startsWith("@") ? 2 : 1)
    .join("/");

/** The file the `react-native` condition (else `default`) names, nested conditions followed. */
function nativeTarget(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (entry === null || typeof entry !== "object") return null;
  const conditions = entry as Json;
  for (const key of ["react-native", "import", "default"]) {
    if (key in conditions) {
      const found = nativeTarget(conditions[key]);
      if (found && !found.endsWith(".d.ts")) return found;
    }
  }
  return null;
}

/** The installed file `spec` resolves to under the `react-native` condition. */
function resolveBare(spec: string): string {
  const name = pkgName(spec);
  const dir = join(SCOPE, name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
    exports?: Json;
  };
  const subpath = `.${spec.slice(name.length)}`;
  const target = nativeTarget(pkg.exports?.[subpath]);
  if (!target)
    throw new Error(
      `${spec}: no export for ${subpath} in the installed ${name}`,
    );
  return join(dir, target);
}

function resolveRelative(from: string, spec: string): string | null {
  const stem = join(dirname(from), spec);
  const candidates = [
    stem,
    ...[".js", ".mjs", ".ts", ".tsx"].map((ext) => stem + ext),
    join(stem, "index.js"),
    join(stem, "index.ts"),
  ];
  return (
    candidates.find((p) => existsSync(p) && !statSync(p).isDirectory()) ?? null
  );
}

/** The code without comments and string contents, so a word in a doc or a message is not a read. */
function codeOf(text: string): string {
  // Quoted strings first, so a `/*` inside one cannot swallow code; template
  // literals stay, so a `${document.title}` inside one is still read.
  return text
    .replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, '""')
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

/** The value specifiers a file imports: `import type` / `export type` are erased and never load. */
function valueSpecifiers(text: string): string[] {
  const specs: string[] = [];
  for (const match of text.matchAll(
    /^\s*(import|export)\s+(type\s+)?[^;]*?\bfrom\s*["']([^"']+)["']/gm,
  )) {
    if (!match[2]) specs.push(match[3] ?? "");
  }
  for (const match of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm))
    specs.push(match[1] ?? "");
  for (const match of text.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g))
    specs.push(match[1] ?? "");
  for (const match of text.matchAll(/\brequire\s*\(\s*["']([^"']+)["']\s*\)/g))
    specs.push(match[1] ?? "");
  return specs;
}

interface Closure {
  files: string[];
  problems: string[];
}

function walk(start: string): Closure {
  const seen = new Set<string>();
  const problems: string[] = [];
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    const code = codeOf(text);
    const where = file.slice(SCOPE.length + 1);
    const global = DOM_GLOBAL.exec(code);
    if (global)
      problems.push(`${where} reads the browser global \`${global[1]}\``);
    if (/\.[jt]sx$/.test(file) || /\bjsxs?\(/.test(code)) {
      const element = HTML_ELEMENT.exec(text);
      if (element) problems.push(`${where} renders an HTML element`);
    }
    for (const spec of valueSpecifiers(text)) {
      if (spec.startsWith(".")) {
        const next = resolveRelative(file, spec);
        if (next) queue.push(next);
        else
          problems.push(
            `${where} imports ${spec}, which is not in the tarball`,
          );
      } else if (spec.startsWith("node:") || PLATFORM.test(spec)) {
        problems.push(`${where} imports the platform module ${spec}`);
      } else if (spec.startsWith("@12-apps/")) {
        queue.push(resolveBare(spec));
      } else if (!NEUTRAL.has(spec)) {
        problems.push(
          `${where} imports ${spec}, which is not renderer-agnostic`,
        );
      }
    }
  }
  return {
    files: [...seen].map((f) => f.slice(SCOPE.length + 1)).sort(),
    problems,
  };
}

describe("the portable non-UI entries, as published", () => {
  it.each(ENTRIES)("%s declares a react-native condition", (spec) => {
    const name = pkgName(spec);
    const pkg = JSON.parse(
      readFileSync(join(SCOPE, name, "package.json"), "utf8"),
    ) as { exports: Json };
    const entry = pkg.exports[`.${spec.slice(name.length)}`];
    expect(entry && typeof entry === "object" && "react-native" in entry).toBe(
      true,
    );
  });

  it.each([...ENTRIES, ...SINGLE_BUILD_ENTRIES])(
    "%s reaches no platform package, browser global or HTML element",
    (spec) => {
      const closure = walk(resolveBare(spec));
      expect(closure.files.length).toBeGreaterThan(0);
      expect(closure.problems).toEqual([]);
    },
  );

  it("refuses the main entry of media-player, which is why ./youtube-url exists", () => {
    const closure = walk(resolveBare("@12-apps/media-player"));
    expect(closure.problems.some((p) => p.includes("browser global"))).toBe(
      true,
    );
  });

  it("catches what it is meant to: the web root of observability-frontend is refused", () => {
    // The control: the same walk over an entry that IS web-only must fail, or
    // the clean answers above prove nothing.
    const closure = walk(
      join(SCOPE, "@12-apps/observability-frontend/src/index.ts"),
    );
    expect(
      closure.problems.some(
        (p) => p.includes("window") || p.includes("@sentry/"),
      ),
    ).toBe(true);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
