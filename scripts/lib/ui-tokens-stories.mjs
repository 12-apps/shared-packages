// `no-story` (FUT-8228): a component a package exports, that draws, and that no
// story of the package names. The painted contrast check reads stories, so such
// a component is one nobody measures.
//
// Exported means named by any `index.ts` or `index.native.ts`, `export *` of a
// file included; one that names another index needs no following, since every
// index is read. A renderer pair shares its name, so the web story answers for the
// native twin; one that exists on native only needs a story that names it.
import { dirname, join } from "node:path/posix";

import ts from "typescript";

import { nameOf } from "./ui-tokens-colour-read.mjs";
import { isStoryFile } from "./ui-tokens-colour.mjs";

const INDEX = /(^|\/)index(\.native)?\.tsx?$/;
const packageOf = (path) => /^packages\/(?:payments\/)?[^/]+/.exec(path)?.[0] ?? "";
const isComponentName = (name) => /^[A-Z]/.test(name) && /[a-z]/.test(name);

/** The file a relative import names, among `files`; the native twin first when the reader is native. */
function resolveIn(files, from, specifier) {
  const base = join(dirname(from), specifier);
  const native = [".native.tsx", ".native.ts", "/index.native.ts"];
  const web = [".tsx", ".ts", "/index.ts", "/index.tsx"];
  const order = /\.native\./.test(from) ? [...native, ...web] : [...web, ...native];
  return order.map((end) => base + end).find((path) => files.has(path));
}

/** `{ name, file }` for every component name an index exports from a file. */
function exportsOf(files, index) {
  return files.get(index).statements.filter((s) => ts.isExportDeclaration(s) && s.moduleSpecifier).flatMap((s) => {
    const file = resolveIn(files, index, s.moduleSpecifier.text);
    if (!file) return [];
    if (!s.exportClause) return declaredIn(files.get(file)).map((name) => ({ name, file }));
    return ts.isNamedExports(s.exportClause)
      ? s.exportClause.elements.map((e) => ({ name: (e.propertyName ?? e.name).text, file }))
      : [];
  });
}

const declarationsOf = (sf) => sf.statements.flatMap((s) => (ts.isVariableStatement(s) ? [...s.declarationList.declarations] : [s]));
const declaredIn = (sf) => declarationsOf(sf).map(nameOf).filter(isComponentName);

const isJsx = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node);
const isStyledCall = (node) => ts.isCallExpression(node) && /^styled[.(]/.test(node.expression.getText());

/** Does the declaration of `name` in this file return an element? A fragment, a context and a constant draw nothing. */
function draws(sf, name) {
  const declaration = declarationsOf(sf).find((d) => !ts.isInterfaceDeclaration(d) && !ts.isTypeAliasDeclaration(d) && nameOf(d) === name);
  let found = false;
  const visit = (node) => {
    if (isJsx(node) || isStyledCall(node)) found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  if (declaration) visit(declaration);
  return found ? declaration : null;
}

/** The identifiers every story of each package writes (comments and strings do not count). */
function namesInStories(files) {
  const named = new Map();
  for (const [path, sf] of files) {
    if (!isStoryFile(path)) continue;
    const names = named.get(packageOf(path)) ?? new Set();
    named.set(packageOf(path), names);
    const visit = (node) => {
      if (ts.isIdentifier(node)) names.add(node.text);
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return named;
}

/** Every exported component with no story, as findings with their `file`. `files` is path -> parsed source. */
export function findMissingStories(files) {
  const stories = namesInStories(files);
  const found = new Map();
  const indexes = [...files.keys()].filter((path) => INDEX.test(path));
  for (const { name, file } of indexes.flatMap((index) => exportsOf(files, index))) {
    if (!isComponentName(name) || stories.get(packageOf(file))?.has(name)) continue;
    const sf = files.get(file);
    const declaration = draws(sf, name);
    if (!declaration) continue;
    const line = sf.getLineAndCharacterOfPosition(declaration.getStart(sf)).line + 1;
    found.set(`${file} ${name}`, { file, rule: "no-story", line, snippet: name });
  }
  return [...found.values()];
}
