import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import ENTRIES from '../../../entries.json';

/**
 * WHAT A THEME-READING HOOK DOWNLOADS (FUT-8337).
 *
 * A bundler places a whole module in one chunk, so a first load that asks only
 * "is the window md or wider" pays for everything in the modules that question
 * reaches. No render can see that: only the module graph can. These tests walk
 * the real source, after TypeScript has dropped what is type-only.
 */

const PROVIDER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGE = resolve(PROVIDER, '../..');

/** This package's own published name, which its source could import itself by. */
const SELF = /^@12-apps\/ui(?:\/|$)/;

const isOwn = (specifier: string): boolean => specifier.startsWith('.') || SELF.test(specifier);

/** The runtime imports of a source file, static and dynamic. */
function runtimeImports(file: string): string[] {
  // The claim is about the files on disk; a mocked fs would only repeat the test.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
  });
  return ts.preProcessFile(outputText).importedFiles.map((imported) => imported.fileName);
}

/**
 * The file a relative specifier, or this package's own published path, names.
 * Throws rather than skip, so a walk never passes by losing an edge.
 */
function sourceFile(from: string, specifier: string): string {
  if (SELF.test(specifier)) {
    const entry = (ENTRIES as Record<string, string>)[specifier.replace(SELF, '') || 'index'];
    if (!entry) throw new Error(`${specifier}, imported by ${from}, is no entry of entries.json`);
    return resolve(PACKAGE, entry);
  }
  const base = resolve(dirname(from), specifier);
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the same real files as above.
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`${specifier}, imported by ${from}, is no source file`);
  return found;
}

/** Every module of this package `entry` loads, itself included, by file name. */
function reached(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [resolve(PROVIDER, entry)];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const from = file;
    queue.push(...runtimeImports(from).filter(isOwn).map((name) => sourceFile(from, name)));
  }
  return [...seen].map((file) => basename(file)).sort();
}

/**
 * The modules that build a MUI theme, and what only they need. Not
 * `field-radius.ts`: `useUiTheme` reads the radius from it, and the
 * `fieldRadiusOverrides` beside it come along.
 */
const BUILDER = [
  'density-overrides.navigation.ts',
  'density-overrides.selection.ts',
  'density-overrides.ts',
  'field-height.ts',
  'mui-bridge.ts',
];

const builderModules = (entry: string): string[] => reached(entry).filter((file) => BUILDER.includes(file));

describe('the theme hooks do not load the theme builder', () => {
  it('the walk finds the whole builder where it is used: under UiProvider', () => {
    expect(builderModules('UiProvider.tsx')).toEqual(BUILDER);
  });

  it('useBreakpointUp / useBreakpointDown load their own module and nothing else', () => {
    expect(reached('use-breakpoint.ts')).toEqual(['use-breakpoint.ts']);
  });

  it('useUiColor loads its own module and the key reader', () => {
    expect(reached('use-ui-color.ts')).toEqual(['ui-color.ts', 'use-ui-color.ts']);
  });

  it('useUiTheme reads the theme without the density overrides or the bridge that builds one', () => {
    expect(reached('use-ui-theme.ts')).toContain('ui-theme-from-mui.ts');
    expect(builderModules('use-ui-theme.ts')).toEqual([]);
  });
});
