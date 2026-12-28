import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import manifest from "../../package.json";

/**
 * What a `react-native` bundle of each entry holds (FUT-7230), walked the way
 * Metro resolves it: the `react-native` export condition, then `.native.*`
 * before the plain file for every relative import.
 */

/** The `?raw` glob helper Vite injects; declared locally to avoid `any`. */
interface RawGlob {
  glob(pattern: string[], options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
}

// eslint-disable-next-line test-flakiness/no-unmocked-fs -- not a filesystem call: `import.meta.glob` is erased by Vite at transform time and the contents are inlined into the bundle, so nothing is read while the test runs. The rule matches the identifier `glob`.
const RAW = (import.meta as unknown as RawGlob).glob(["../**/*.ts", "../**/*.tsx", "!../**/__tests__/**"], {
  query: "?raw",
  import: "default",
  eager: true,
});
/** The package's checked-in source, keyed by path from the package root. */
const SOURCES = new Map(Object.entries(RAW).map(([key, source]) => [posix.join("src/__tests__", key), source]));
const EXPORTS = manifest.exports as Record<string, string | { "react-native"?: string }>;

const SUFFIXES = [".native.ts", ".native.tsx", ".ts", ".tsx"];
const DOM = new Set(["window", "document", "location"]);

function resolveNative(from: string, specifier: string): string {
  const stem = posix.join(posix.dirname(from), specifier);
  const candidates = [...SUFFIXES.map((suffix) => stem + suffix), ...SUFFIXES.map((suffix) => `${stem}/index${suffix}`)];
  const found = candidates.find((candidate) => SOURCES.has(candidate));
  if (!found) throw new Error(`${specifier} from ${from} resolves to nothing`);
  return found;
}

/** A relative module this node loads at runtime, or `null` (a type-only import is erased). */
function loads(node: ts.Node): string | null {
  const isImport = ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly;
  const isExport = ts.isExportDeclaration(node) && !node.isTypeOnly;
  if (!isImport && !isExport) return null;
  const from = (node as ts.ImportDeclaration | ts.ExportDeclaration).moduleSpecifier;
  return from && ts.isStringLiteral(from) && from.text.startsWith(".") ? from.text : null;
}

/** Whether `node` reads a browser global by name (not a property or a key called the same). */
function readsDom(node: ts.Node): boolean {
  if (!ts.isIdentifier(node) || !DOM.has(node.text)) return false;
  const parent = node.parent;
  const isMemberName = (ts.isPropertyAccessExpression(parent) || ts.isPropertySignature(parent)) && parent.name === node;
  return !isMemberName;
}

/** Every file the entry pulls in, and those among them that read the DOM. */
function graph(subpath: string): { files: string[]; dom: string[] } {
  const entry = EXPORTS[subpath];
  const condition = typeof entry === "object" ? entry["react-native"] : undefined;
  if (!condition) throw new Error(`${subpath} has no react-native condition`);
  const queue = [posix.normalize(condition)];
  const seen = new Set(queue);
  const dom = new Set<string>();
  for (const current of queue) {
    const visit = (node: ts.Node): void => {
      if (readsDom(node)) dom.add(current);
      const specifier = loads(node);
      if (specifier) {
        const next = resolveNative(current, specifier);
        if (!seen.has(next)) queue.push(next);
        seen.add(next);
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(current, SOURCES.get(current) ?? "", ts.ScriptTarget.Latest, true));
  }
  return { files: [...queue].sort(), dom: [...dom] };
}

/** The `.native` sibling Metro would take instead of `file`. */
const twinOf = (file: string): string => file.replace(/(?<!\.native)(\.tsx?)$/, ".native$1");

describe("the react-native graph", () => {
  const entries = ["./react", "./node", "./manifest/web"];

  it.each(entries)("%s reads no window, document or location", (subpath) => {
    expect(graph(subpath).dom).toEqual([]);
  });

  it.each(entries)("%s holds no web file that has a native twin", (subpath) => {
    const shadowed = graph(subpath).files.filter((file) => twinOf(file) !== file && SOURCES.has(twinOf(file)));

    expect(shadowed).toEqual([]);
  });

  it("gives the phone the native files", () => {
    expect(graph("./react").files).toEqual(
      expect.arrayContaining(["src/react/index.native.ts", "src/react/platform.native.ts"]),
    );
    expect(graph("./node").files).toEqual(
      expect.arrayContaining(["src/node/socket-url.native.ts", "src/react/platform.native.ts"]),
    );
    expect(graph("./manifest/web").files).toContain("src/react/index.native.ts");
  });

  it("keeps React out of the node entry", () => {
    expect(graph("./node").files.filter((file) => file.endsWith(".tsx"))).toEqual([]);
  });
});
