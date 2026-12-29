/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files and never write: the assertion IS about what is on disk, so
   a mocked filesystem would prove nothing. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * `./react` and `./manifest/web` draw one set of files on the web and on React
 * Native: all they reach there, the two lazy screens included, is drawn from
 * pieces of `@12-apps/ui` that have a native build, with no HTML and no style
 * escape. The browser's push client stays out of a device's reach.
 * What they render is `react/__tests__`'s, in both lanes.
 */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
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

const STATIC = /\b(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s+['"]([^'"]+)['"]/g;
const DYNAMIC = /(?<!\btypeof )\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;

/** Every module and every package reached at run time; a type import reaches nothing. */
function closure(path: string, files = new Set<string>(), bare = new Set<string>()): { files: string[]; bare: string[] } {
  if (!files.has(path)) {
    files.add(path);
    const source = code(path);
    for (const match of [...source.matchAll(STATIC), ...source.matchAll(DYNAMIC)]) {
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
/** A lower-case tag; a type argument (`Promise<boolean>`) follows a name. */
const RAW_HTML = /(?<!\w)<[a-z][\w-]*(?=[\s/>])/;
const ESCAPE = /\bPlatform\b|\b(?:sx|style|className|as)=|\bstyled\b|@mui\/|#[0-9a-f]{3,8}\b/i;

const PUSH_CLIENT = 'src/react/web-push-client.ts';
/** Where a browser global may be named: the one question asked of the page. */
const IN_A_PAGE = ['src/react/page.ts'];

describe.each([
  { subpath: './react', source: 'src/react/device.ts', web: 'src/react/index.ts', globals: IN_A_PAGE },
  // The mail previews keep their choice in the address bar: `email/preview-screen-native-entry.test.ts`.
  { subpath: './manifest/web', source: 'src/manifest/device.ts', web: 'src/manifest/web.ts', globals: ['src/email/previews/react/address-bar.ts', ...IN_A_PAGE] },
])('$subpath on React Native', ({ subpath, source: entrySource, web, globals }) => {
  const reached = closure(entrySource);

  it('declares a react-native condition, first, naming the build of its entry', () => {
    const entry = manifest('package.json').exports[subpath];
    const built = entrySource.replace('src/', './dist/').replace(/\.ts$/, '');
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: `${built}.d.ts`, default: `${built}.js` });
  });

  it('leaves the push client of a browser to the web entry', () => {
    expect(closure(web).files).toContain(PUSH_CLIENT);
    expect(reached.files).not.toContain(PUSH_CLIENT);
  });

  it('reaches both lazy screens, and no file of its own for a platform', () => {
    expect(reached.files).toEqual(
      expect.arrayContaining(['bell-button', 'panel', 'live-card', 'preferences-screen', 'web-push-setup'].map((name) => `src/react/${name}.tsx`)),
    );
    expect(reached.files.filter((file) => /\.(?:native|web)\./.test(file))).toEqual([]);
  });

  it('draws no HTML element and escapes to no style or platform', () => {
    expect(reached.files.filter((file) => [RAW_HTML, ESCAPE].some((ban) => ban.test(code(file))))).toEqual([]);
  });

  it('names a browser global only where a page is asked for', () => {
    expect(reached.files.filter((file) => BROWSER_GLOBAL.test(code(file))).sort()).toEqual(globals);
  });

  it('imports only React and ui pieces that declare a native build', () => {
    const ui = manifest('../ui/package.json').exports;
    const pieces = reached.bare.filter((spec) => spec !== 'react');
    expect(pieces).toContain('@12-apps/ui/layout/RowButton');
    expect(pieces.filter((piece) => !('react-native' in (ui[piece.replace('@12-apps/ui', '.')] ?? {})))).toEqual([]);
  });
});

it('the guard bites on each escape', () => {
  expect(RAW_HTML.test('<section aria-live="polite">')).toBe(true);
  expect(RAW_HTML.test('Promise<boolean>')).toBe(false);
  for (const escape of ['<Box sx={{ p: 1 }}>', '<Text as="p">', "from '@mui/material'", 'Platform.select({ web: 1 })', "'#fff'"]) {
    expect(ESCAPE.test(escape)).toBe(true);
  }
});
/* eslint-enable test-flakiness/no-unmocked-fs */
