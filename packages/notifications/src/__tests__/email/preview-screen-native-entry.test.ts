/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files and never write: the assertion IS about what is on disk, so
   a mocked filesystem would prove nothing. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * `./email/previews/react` is one source for the web and React Native: all it
 * reaches is drawn from pieces of `@12-apps/ui` that have a native build, with
 * no HTML, no style escape and no platform branch. What it renders is
 * `preview-screen-suite.tsx`'s, in both lanes.
 */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HOME = 'src/email/previews/react';
const read = (path: string): string => readFileSync(join(pkgRoot, path), 'utf8');

interface Manifest {
  exports: Record<string, Record<string, unknown>>;
}
const manifest = (path: string): Manifest => JSON.parse(read(path)) as Manifest;

/** The source without comments, so a docstring naming `window` does not count. */
const code = (path: string): string =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** Every module and every package reached at run time; a type import reaches nothing. */
function closure(path: string, files = new Set<string>(), bare = new Set<string>()): { files: string[]; bare: string[] } {
  if (!files.has(path)) {
    files.add(path);
    for (const match of code(path).matchAll(/\b(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s+['"]([^'"]+)['"]/g)) {
      const spec = match[1] ?? '';
      const stem = join(dirname(path), spec);
      const next = ['.ts', '.tsx', '/index.ts'].map((end) => stem + end);
      if (!spec.startsWith('.')) bare.add(spec);
      else closure(next.find((file) => existsSync(join(pkgRoot, file))) ?? stem, files, bare);
    }
  }
  return { files: [...files], bare: [...bare] };
}

const BROWSER_GLOBAL = /\b(?:window|document|sessionStorage|localStorage|navigator)\b/;
const RAW_HTML = /<[a-z][\w-]*(?=[\s/>])(?![^<>]*\bextends\b)/;
const ESCAPE = /\bPlatform\b|\b(?:sx|style|className|component|as)=|\bstyled\b|#[0-9a-f]{3,8}\b/i;

describe('the preview screen entry on React Native', () => {
  const reached = closure(`${HOME}/index.tsx`);

  it('declares a react-native condition, first, naming the same build as default', () => {
    const entry = manifest('package.json').exports['./email/previews/react'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
  });

  it('is one source: no file of its own for a platform', () => {
    expect(reached.files).toEqual(
      expect.arrayContaining(['preview-screen', 'message-list', 'message-view', 'loadable'].map((name) => `${HOME}/${name}.tsx`)),
    );
    expect(reached.files.filter((file) => /\.(?:native|web)\./.test(file))).toEqual([]);
  });

  it('draws no HTML element and escapes to no style or platform', () => {
    expect(reached.files.filter((file) => [RAW_HTML, ESCAPE].some((ban) => ban.test(code(file))))).toEqual([]);
  });

  it('names a browser global in the address module alone', () => {
    expect(reached.files.filter((file) => BROWSER_GLOBAL.test(code(file)))).toEqual([`${HOME}/address-bar.ts`]);
  });

  it('the guard bites on each of them', () => {
    expect(RAW_HTML.test('<iframe srcDoc={html} />')).toBe(true);
    for (const escape of ['<Box sx={{ p: 1 }}>', '<Text as="p">', 'Platform.select({ web: 1 })', "'#fff'"]) {
      expect(ESCAPE.test(escape)).toBe(true);
    }
  });

  it('imports only React and ui pieces that declare a native build', () => {
    const ui = manifest('../ui/package.json').exports;
    const pieces = reached.bare.filter((spec) => spec !== 'react');
    expect(pieces).toContain('@12-apps/ui/media/HtmlFrame');
    expect(pieces.filter((piece) => !('react-native' in (ui[piece.replace('@12-apps/ui', '.')] ?? {})))).toEqual([]);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
