/**
 * @vitest-environment node
 *
 * No contrast ratio is written anywhere but where the default theme is defined
 * (FUT-8028): every calculation reads the theme's `contrast`. Web, native and
 * Storybook alike, and with no list of exceptions.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../..');
/** The one place: the numbers a host that states none gets. */
const DEFINITION = 'src/tokens/contrast.core.ts';

/** The functions that take a ratio to hold. */
const TAKES_RATIO =
  /^(?:holdContrast|inkOver|inkOn|inkOverWash|contrastText|worstRatio|holdsAt|heldStops|edgeOnSurfaces|readableInk|liftedInk|gradientBasis|resolveFieldEdge\w*|augmentColor|\w*(?:Contrast|MinRatio))$/;
const MEASURES_RATIO = /contrast|ratio|luminance|0\.05/i;
const NAMES_RATIO = /contrast|(?:min|target)_?ratio/i;
const COMPARES = new Set([
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.LessThanToken,
]);

/** A ratio somebody chose. 1 and 21 are the ends a ratio can physically have. */
const isRatio = (node: ts.Node | undefined): boolean =>
  node !== undefined && ts.isNumericLiteral(node) && Number(node.text) > 1 && Number(node.text) < 21;

const isFixedRatio = (node: ts.Node, source: ts.SourceFile): boolean => {
  if (ts.isIdentifier(node)) return node.text === 'DEFAULT_CONTRAST';
  if (ts.isCallExpression(node)) {
    const called = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
    return TAKES_RATIO.test(called.getText(source)) && node.arguments.some(isRatio);
  }
  if (ts.isBinaryExpression(node) && COMPARES.has(node.operatorToken.kind)) {
    const [left, right] = [node.left, node.right];
    return (isRatio(left) && MEASURES_RATIO.test(right.getText(source))) || (isRatio(right) && MEASURES_RATIO.test(left.getText(source)));
  }
  if (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isPropertyAssignment(node) || ts.isBindingElement(node)) {
    return isRatio(node.initializer) && NAMES_RATIO.test(node.name.getText(source));
  }
  return false;
};

const fixedRatios = (file: string, code: string): string[] => {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const walk = (node: ts.Node): void => {
    if (isFixedRatio(node, source)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      found.push(`${file}:${line + 1} ${node.getText(source).slice(0, 80)}`);
    }
    ts.forEachChild(node, walk);
  };
  walk(source);
  return found;
};

/* eslint-disable test-flakiness/no-unmocked-fs -- the package's own sources are what this reads */
const sourceFiles = () => ['src', '.storybook'].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .map((name) => relative(ROOT, join(ROOT, folder, name)))
    .filter((name) => /\.tsx?$/.test(name) && !/__tests__|\.test\.|\.d\.ts$/.test(name)),
);

describe('no contrast ratio is written outside the default theme', () => {
  it('reads every source file of the package, web, native and Storybook', () => {
    const files = sourceFiles();
    expect(files).toContain(DEFINITION);
    expect(files).toContain('.storybook/step-contrast.ts');
    expect(files.some((name) => name.endsWith('.native.tsx'))).toBe(true);

    const found = files
      .filter((name) => name !== DEFINITION)
      .flatMap((name) => fixedRatios(name, readFileSync(join(ROOT, name), 'utf8')));
    expect(found).toEqual([]);
  });
  /* eslint-enable test-flakiness/no-unmocked-fs */

  it.each([
    ['a comparison', 'const ok = getContrastRatio(ink, fill) >= 4.5;'],
    ['a measured luminance', 'const ok = (high + 0.05) / (low + 0.05) >= 3;'],
    ['a default argument', 'function f(ink: string, minContrast = 4.5) {}'],
    ['a named constant', 'const LABEL_MIN_CONTRAST = 4.55;'],
    ['a literal handed to the calculation', 'const ink = holdContrast(typed, grounds, 7, absolutes);'],
    ['the default read elsewhere', 'const min = DEFAULT_CONTRAST.text;'],
  ])('catches %s', (_name, code) => {
    expect(fixedRatios('sample.ts', code)).toHaveLength(1);
  });

  it('lets a calculation read the theme, and a theme declare its own', () => {
    expect(fixedRatios('sample.ts', 'const ink = holdContrast(typed, grounds, theme.contrast.text, absolutes);')).toEqual([]);
    expect(fixedRatios('sample.ts', 'const theme = { contrast: { text: 7, nonText: 4.5 } };')).toEqual([]);
  });
});
