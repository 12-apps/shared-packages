import { dirname, resolve } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import WEB from '../../../entries.json';
import NATIVE from '../../../entries.native.json';
import * as onDevice from '../color.entry.native';
import * as onWeb from '../color.entry';

/**
 * `@12-apps/ui/tokens/color` IS THE CONTRAST FORMULA AND NOTHING ELSE (FUT-8227).
 *
 * `@12-apps/app-shell`'s root promises that it needs no framework, and it calls the formula from this entry. One import
 * added to a file behind it would bring React or MUI to every host of that root, and no render would show it.
 */
const importsOf = (file: string): string[] =>
  ts.preProcessFile(ts.sys.readFile(file) ?? '').importedFiles.map(({ fileName }) => fileName);

/** Every import of the entry and of all it reaches; a package's name is kept as it is, a file's is its path in src/tokens. */
function graphOf(file: string): string[] {
  return importsOf(file).flatMap((name) =>
    name.startsWith('./') ? [name, ...graphOf(`${resolve(dirname(file), name)}.ts`)] : [name],
  );
}

describe.each([
  ['the web', WEB['tokens/color']],
  ['a device', NATIVE['tokens/color']],
])('the tokens/color entry on %s', (_, entry) => {
  it('reaches two files that import nothing: no React, no MUI, no other token', () => {
    expect(new Set(graphOf(resolve(process.cwd(), entry)))).toEqual(new Set(['./color', './contrast.core']));
  });
});

describe('what the entry gives', () => {
  it('is the same on the web and on a device', () => {
    expect({ ...onDevice }).toEqual({ ...onWeb });
  });

  it('has the formula and the declared contrast', () => {
    expect(onWeb.getContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(onWeb.resolveContrast()).toEqual({
      text: 4.5,
      large: 3,
      nonText: 3,
      brand: 4.5,
      disabledLabel: { min: 2.8, aim: 3, max: 3.2 },
    });
  });
});
