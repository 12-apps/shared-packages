// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

/* eslint-disable test-flakiness/no-unmocked-fs --
   the real source tree IS the subject: this asserts the module graph a
   consumer installs, which a memfs fixture could not. Reads only, of the
   working tree; nothing another case could observe. */

import * as hostedReturn from "../hosted-return";
import * as live from "../live";
import * as taxId from "../tax-id";

/**
 * The narrow entries a host imports on its first paint (FUT-1055):
 * `hosted-return`, `live` and `tax-id`. None may reach a checkout screen.
 *
 * Each case walks the entry's module graph through every import form a
 * file can take: `import … from`, `export … from`, a side-effect
 * `import "…"`, and a dynamic `import("…")` (a lazy screen is still one a host
 * fetches through this entry). `import type` is followed too: harmless at run
 * time, but a type file that grows a value import would join the graph unseen
 * otherwise. Each graph is pinned twice: no component file and no package but
 * the ones named, and the exact file list, so a file joining the graph is a
 * decision rather than a drift. The walk's own spellings are pinned below.
 */
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** `import|export … from "x"`, a side-effect `import "x"`, and a dynamic `import("x")`. */
const IMPORT_FORMS = [
  /(?:^|[\n;])\s*(?:import|export)\s[^;]*?from\s+["']([^"']+)["']/g,
  /(?:^|[\n;])\s*import\s+["']([^"']+)["']/g,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
];

function resolve(from: string, spec: string): string {
  const base = path.resolve(path.dirname(from), spec);
  for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
    try {
      readFileSync(candidate);
      return candidate;
    } catch {
      // Not this spelling.
    }
  }
  throw new Error(`cannot resolve ${spec} from ${from}`);
}

/** The specifiers a source text imports, re-exports, imports for effect or imports lazily. */
function specifiersIn(text: string): string[] {
  return IMPORT_FORMS.flatMap((form) => [...text.matchAll(form)].map((match) => match[1] as string));
}

/** The specifiers one file reaches. */
function importsOf(file: string): string[] {
  return specifiersIn(readFileSync(file, "utf8"));
}

/** Every file reachable from `from` through relative imports, and every package specifier met on the way. */
function walk(from: string, seen: ReadonlySet<string> = new Set()): { files: Set<string>; external: Set<string> } {
  const reached = { files: new Set([...seen, from]), external: new Set<string>() };
  for (const spec of importsOf(from)) {
    if (!spec.startsWith(".")) {
      reached.external.add(spec);
      continue;
    }
    const next = resolve(from, spec);
    if (reached.files.has(next)) continue;
    const deeper = walk(next, reached.files);
    deeper.files.forEach((file) => reached.files.add(file));
    deeper.external.forEach((name) => reached.external.add(name));
  }
  return reached;
}

function graph(entry: string): { files: string[]; external: string[] } {
  const { files, external } = walk(path.join(SRC, entry, "index.ts"));
  return { files: [...files].map((file) => path.relative(SRC, file)).sort(), external: [...external].sort() };
}

const ENTRIES = [
  {
    entry: "hosted-return",
    components: [],
    packages: [],
    files: [
      "components/checkout/basket.ts",
      "components/checkout/debit-types.ts",
      "components/checkout/decline.ts",
      "components/checkout/google-pay-params.ts",
      "components/checkout/hosted-page.ts",
      "components/checkout/hosted-return.ts",
      "components/checkout/hosted-store.ts",
      "components/checkout/types.ts",
      "hosted-return/index.ts",
    ],
  },
  {
    // A provider, not a screen: the one component file is the context itself.
    entry: "live",
    components: ["components/checkout/live-context.tsx"],
    packages: ["react"],
    files: [
      "components/checkout/live-context.tsx",
      "components/checkout/poll-delay.ts",
      "components/checkout/poll-hint.ts",
      "components/checkout/poll-live.ts",
      "components/checkout/poll-loop.ts",
      "components/checkout/poll-rearm.ts",
      "components/checkout/types.ts",
      "components/checkout/debit-types.ts",
      "components/checkout/decline.ts",
      "components/checkout/google-pay-params.ts",
      "live/index.ts",
      "result.ts",
    ].sort(),
  },
  {
    entry: "tax-id",
    components: [],
    packages: [],
    files: ["card/copy.ts", "card/cpf.ts", "card/format.ts", "card/tax-id.ts", "tax-id/index.ts"],
  },
] as const;

describe.each(ENTRIES)("@12-apps/payments-frontend/$entry", ({ entry, components, packages, files }) => {
  it("reaches no component and no package but the ones named", () => {
    const reached = graph(entry);
    expect(reached.files.filter((file) => file.endsWith(".tsx"))).toEqual([...components]);
    expect(reached.external).toEqual([...packages]);
  });

  it("is these files and no more", () => {
    expect(graph(entry).files).toEqual([...files]);
  });
});

/**
 * What a `react-native` bundle of an entry LOADS (FUT-7155), walked the way
 * Metro resolves it: the file the export condition names, then `.native.*`
 * before the plain file for every relative import. `import type` is erased and
 * not followed here: `locales` types its packs with interfaces that live in
 * component files, and none of those is loaded.
 */
const EXPORTS = JSON.parse(readFileSync(path.join(SRC, "../package.json"), "utf8")).exports as Record<
  string,
  string | { "react-native": string; default: string }
>;
const DOM_GLOBALS = new Set(["window", "document", "navigator", "location", "history", "localStorage", "sessionStorage"]);

function resolveNative(from: string, spec: string): string {
  const base = path.resolve(path.dirname(from), spec);
  return [`${base}.native.ts`, `${base}.native.tsx`].find((file) => existsSync(file)) ?? resolve(from, spec);
}

/** The specifier `node` loads at run time, or null. */
function loaded(node: ts.Node): string | null {
  const isImport = ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly;
  const isExport = ts.isExportDeclaration(node) && !node.isTypeOnly;
  const from = isImport || isExport ? node.moduleSpecifier : undefined;
  if (from && ts.isStringLiteral(from)) return from.text;
  const isLazy = ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword;
  const lazy = isLazy ? node.arguments[0] : undefined;
  return lazy && ts.isStringLiteral(lazy) ? lazy.text : null;
}

/** Whether a function around `node` takes a parameter called `name`, which is then what the name means. */
function isParameter(node: ts.Node, name: string): boolean {
  if (ts.isFunctionLike(node) && node.parameters.some((parameter) => parameter.name.getText() === name)) return true;
  return node.parent ? isParameter(node.parent, name) : false;
}

/** Whether `node` reads a DOM global by name: a key, a member or a parameter called the same does not. */
function readsDom(node: ts.Node): boolean {
  if (!ts.isIdentifier(node) || !DOM_GLOBALS.has(node.text)) return false;
  const { parent } = node;
  const isName = (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) && parent.name === node;
  return !isName && !isParameter(node, node.text);
}

/** The files a native bundle of `subpath` holds, the packages it loads, and the files among them that name a DOM global. */
function nativeGraph(subpath: string): { files: string[]; external: string[]; dom: string[] } {
  const entry = EXPORTS[subpath];
  const start = path.join(SRC, "..", typeof entry === "object" ? entry["react-native"] : String(entry));
  const files = new Set([start]);
  const external = new Set<string>();
  const dom = new Set<string>();
  for (const file of files) {
    const visit = (node: ts.Node): void => {
      if (readsDom(node)) dom.add(file);
      const spec = loaded(node);
      if (spec?.startsWith(".")) files.add(resolveNative(file, spec));
      else if (spec) external.add(spec);
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true));
  }
  const named = (paths: Set<string>): string[] => [...paths].map((file) => path.relative(SRC, file)).sort();
  return { files: named(files), external: [...external].sort(), dom: named(dom) };
}

const NATIVE_ENTRIES = [
  {
    subpath: "./hosted-return",
    packages: [],
    files: [
      "components/checkout/basket.ts",
      "components/checkout/hosted-page.native.ts",
      "components/checkout/hosted-return.ts",
      "components/checkout/hosted-store.ts",
      "hosted-return/index.native.ts",
    ],
  },
  {
    // Data alone: every pack from the file that holds it, never a barrel that also exports a form.
    subpath: "./locales",
    packages: [],
    files: [
      "activation/screens/copy-en-US.ts",
      "activation/screens/copy-pt-BR.ts",
      "card/en-US.ts",
      "card/pt-BR.ts",
      "components/checkout/en-US.ts",
      "components/checkout/list/bank-en-US.ts",
      "components/checkout/list/bank-pt-BR.ts",
      "components/checkout/list/en-US.ts",
      "components/checkout/list/pt-BR.ts",
      "components/checkout/pt-BR.ts",
      "components/checkout/screens-en-US.ts",
      "components/checkout/screens-pt-BR.ts",
      "components/platform/en-US.ts",
      "components/platform/pt-BR.ts",
      "components/settings-en-US.ts",
      "components/settings-pt-BR.ts",
      "locales.ts",
      "tender-split/en-US.ts",
      "tender-split/pt-BR.ts",
    ],
  },
  {
    // A screen of `@12-apps/ui`'s native pieces (FUT-7240): no MUI, no react-native import, no web card or panel.
    subpath: "./tender-split",
    packages: [
      "@12-apps/ui/data-display/Progress",
      "@12-apps/ui/form/Button",
      "@12-apps/ui/form/Input",
      "@12-apps/ui/icons",
      "@12-apps/ui/layout/Box",
      "@12-apps/ui/layout/BoxButton",
      "@12-apps/ui/layout/ScrollArea",
      "@12-apps/ui/typography/Text",
      "react",
    ],
    files: [
      "tender-split/en-US.ts",
      "tender-split/index.native.ts",
      "tender-split/math.ts",
      "tender-split/pt-BR.ts",
      "tender-split/tender-cards.native.tsx",
      "tender-split/tender-split.base.ts",
      "tender-split/tender-split.native.tsx",
      "tender-split/use-tender-split.ts",
    ],
  },
] as const;

describe.each(NATIVE_ENTRIES)("@12-apps/payments-frontend $subpath under react-native", ({ subpath, packages, files }) => {
  it("loads no package but the ones named, and names no DOM global", () => {
    expect(nativeGraph(subpath)).toMatchObject({ external: [...packages], dom: [] });
  });

  it("is these files and no more", () => {
    expect(nativeGraph(subpath).files).toEqual([...files]);
  });
});

it("the web build of ./tender-split reaches its own card and panel, and no native file", () => {
  const { files } = graph("tender-split");
  expect(files).toEqual(expect.arrayContaining(["tender-split/tender-card.tsx", "tender-split/tender-split.tsx"]));
  expect(files.filter((file) => file.includes(".native."))).toEqual([]);
});

it("the native walk refuses an entry that does reach a screen", () => {
  const root = nativeGraph(".");
  expect(root.external).toContain("@mui/material");
  expect(root.dom).toContain("components/checkout/transport.ts");
});

describe("the walk sees every import form (code review B1)", () => {
  it.each([
    ['import { a } from "../x";', "../x"],
    ['export { a } from "../x";', "../x"],
    ['import type { A } from "../x";', "../x"],
    ['import "../components/checkout/checkout-flow";', "../components/checkout/checkout-flow"],
    ['const flow = () => import("../components/checkout/checkout-flow");', "../components/checkout/checkout-flow"],
    ["const flow = () => import( '../x' );", "../x"],
  ])("%s", (text, specifier) => {
    expect(specifiersIn(text)).toEqual([specifier]);
  });

  it("does not read a word that merely contains import", () => {
    expect(specifiersIn('const reimport = "../x"; // importing nothing')).toEqual([]);
  });
});

describe("what the narrow entries export", () => {
  it("hosted-return answers the host gate's question and names the parked entry's key", () => {
    expect(typeof hostedReturn.hostedCheckoutReturnPending).toBe("function");
    expect(hostedReturn.HOSTED_ORDER_STORAGE_KEY).toBe("payments.checkout.hostedOrder");
    expect(typeof hostedReturn.basketSignature).toBe("function");
  });

  it("live hands the provider and its default cadence", () => {
    expect(typeof live.CheckoutLiveProvider).toBe("function");
    expect(live.DEFAULT_LIVE_INTERVAL_MS).toBe(15_000);
  });

  it("tax-id checks a CPF and a CNPJ", () => {
    expect(taxId.isValidCpfOrCnpj("529.982.247-25")).toBe(true);
    expect(taxId.formatCpf("52998224725")).toBe("529.982.247-25");
    expect(typeof taxId.validateCpf).toBe("function");
    expect(typeof taxId.validateCpfOrCnpj).toBe("function");
  });
});
