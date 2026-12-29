// The COLLECTING half of the ui-tokens scanner (FUT-2585): which files are in
// scope, one type-checked program over them, and every finding counted per
// `file — rule`. What counts as a finding is `./ui-tokens-scan.mjs`.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";

import { isStyledWeb, scanSource } from "./ui-tokens-scan.mjs";
import { findMissingStories } from "./ui-tokens-stories.mjs";

/** Whole folders, never a list of files: a new file is read the day it is written. */
const ROOTS = ["packages/ui/src", "packages/app-shell/src", "packages/report-builder/src", "packages/payments/frontend/src"];
/** Tests, their helpers, and the one unexported worked example ship nothing; `tokens/` is where a colour is calculated. */
const OUT_OF_SCOPE = /(__tests__|\/test-utils\/|\/e2e\/|\.test\.|\.spec\.|\.example\.|\.d\.ts$|^packages\/ui\/src\/tokens\/)/;

/** The files in scope, repo-relative, sorted. Stories are in it, for the two rules that read them. */
export function scopeFiles(repoRoot = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const path = relative(repoRoot, full);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(name) && !OUT_OF_SCOPE.test(path)) files.push(path);
    }
  };
  for (const root of ROOTS) walk(join(repoRoot, root));
  return files.sort();
}

/** The files whose LENGTHS are read, and so the only ones that need a type checker. */
const needsTypes = (path) => isStyledWeb(path) && !/\.(stories|native)\./.test(path);

/**
 * One program over the scope, with every import resolved — MUI's and React's
 * included. Resolving only relative imports was tried (3s instead of ~15s) and
 * undone: with MUI unresolved a `styled()` callback's props and a component's
 * props type as `any`, and `minWidth: CIRCLE_SIZE[size]` went unreported.
 */
function createScopeProgram(files) {
  return ts.createProgram(files, {
    jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler, noEmit: true, types: [], strict: true,
    noUncheckedIndexedAccess: true, skipLibCheck: true, esModuleInterop: true, allowSyntheticDefaultImports: true,
  });
}

/** The parsed file: the program's own where it has one, a plain parse where only the colours are read. */
function readSource(repoRoot, file, program) {
  const full = join(repoRoot, file);
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return (needsTypes(file) && program.getSourceFile(full)) || ts.createSourceFile(full, readFileSync(full, "utf8"), ts.ScriptTarget.Latest, true, kind);
}

/** `file — rule` -> count, and the lines behind each, over the whole scope. */
export function collectFindings(repoRoot = process.cwd()) {
  const counts = new Map();
  const detail = new Map();
  const files = scopeFiles(repoRoot);
  const program = createScopeProgram(files.filter(needsTypes).map((f) => join(repoRoot, f)));
  const checker = program.getTypeChecker();
  const sources = new Map(files.map((file) => [file, readSource(repoRoot, file, program)]));
  const all = files.flatMap((file) => {
    const sf = sources.get(file);
    return scanSource(file, sf.text, needsTypes(file) ? checker : null, sf).map((f) => ({ file, ...f }));
  });
  for (const f of [...all, ...findMissingStories(sources)]) {
    const key = `${f.file} — ${f.rule}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    detail.set(key, [...(detail.get(key) ?? []), `${f.file}:${f.line} ${f.snippet}`]);
  }
  return { counts, detail };
}
