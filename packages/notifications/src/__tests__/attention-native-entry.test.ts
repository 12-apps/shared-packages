/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files and never write: the assertion IS about what is on disk, so
   a mocked filesystem would prove nothing. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * `./attention/react` on React Native: one set of drawn files for both
 * platforms, and a `.native.ts` twin for each thing asked of the device. The
 * twins are followed here as the build's own pass follows them.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = 'attention/react/index.native.ts';
const WEB_ENTRY = 'attention/react/index.ts';
/** What a phone has its own way of doing, and so the only files with a twin. */
const services = (): string[] => ['app-background', 'attention-sound', 'attention-vibration', 'focus-after-fold', 'preferences-storage', 'use-clear-of-controls'];

const exportsOf = (manifest: string): Record<string, Record<string, unknown>> =>
  (JSON.parse(readFileSync(join(SRC, manifest), 'utf8')) as { exports: Record<string, Record<string, unknown>> }).exports;

const source = (file: string): string => readFileSync(join(SRC, file), 'utf8');
/** The source with its comments cut, so a sentence naming `window` does not count. */
const code = (file: string): string => source(file).replace(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/.*$/gm, '');

const IMPORT = /\b(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s+['"]([^'"]+)['"]/g;
const specifiersOf = (file: string): string[] => [...code(file).matchAll(IMPORT)].map((found) => found[1] ?? '');

/** What a relative import takes: the twin first on a device, as the build's `resolveExtensions` has it. */
const taken = (from: string, specifier: string, ends: readonly string[]): string => {
  const stem = join(dirname(from), specifier);
  return ends.map((end) => stem + end).find((file) => existsSync(join(SRC, file))) ?? stem;
};

/** Every file reached at run time from `entry`, itself included. */
function reach(entry: string, ends: readonly string[]): string[] {
  const files = [entry];
  for (const file of files) {
    const next = specifiersOf(file).filter((specifier) => specifier.startsWith('.'));
    files.push(...new Set(next.map((specifier) => taken(file, specifier, ends)).filter((found) => !files.includes(found))));
  }
  return files;
}

const onDevice = (): string[] => reach(ENTRY, ['.native.ts', '.tsx', '.ts']);
const onPage = (): string[] => reach(WEB_ENTRY, ['.tsx', '.ts']);
const naming = (ban: RegExp): string[] => onDevice().filter((file) => ban.test(code(file)));

const BROWSER = /\b(?:window|document|localStorage|sessionStorage|navigator|AudioContext)\b/;
const HTML_TAG = /(?<!\w)<[a-z][\w-]*(?=[\s/>])/;
const STYLE_ESCAPE = /\bPlatform\b|\b(?:sx|style|className)=|\bstyled\b|@mui\/|@emotion\//;

describe('./attention/react on React Native', () => {
  it('declares the condition first, naming a build of its own', () => {
    const entry = exportsOf('../package.json')['./attention/react'] ?? {};
    expect(Object.keys(entry)[0]).toBe('react-native');
    expect(entry['react-native']).toEqual({
      types: './dist/attention/react/index.native.d.ts',
      default: './dist/attention/react/index.native.js',
    });
  });

  it("takes the phone's twin of every service, and no browser file that has one", () => {
    const twins = services().map((name) => `attention/react/${name}.native.ts`);
    const browsers = services().map((name) => `attention/react/${name}.ts`);
    const reached = onDevice();
    const taking = reached.filter((entry) => entry.includes('.native.') && entry !== ENTRY).sort();
    const left = reached.filter((entry) => browsers.includes(entry));
    expect(taking).toEqual(twins);
    expect(left).toEqual([]);
    expect(naming(BROWSER)).toEqual([]);
  });

  it('draws the files the page draws', () => {
    const drawn = (reached: string[]): string[] => reached.filter((name) => name.endsWith('.tsx')).sort();
    const device = drawn(onDevice());
    expect(device).toEqual(drawn(onPage()));
    expect(device).toContain('attention/react/attention-opened-dock.tsx');
  });

  it('writes no HTML element, no style of its own and no question of the platform', () => {
    expect([...naming(HTML_TAG), ...naming(STYLE_ESCAPE)]).toEqual([]);
  });

  it('imports only React, React Native and ui pieces that have a native build', () => {
    const pieces = [...new Set(onDevice().flatMap(specifiersOf))].filter((name) => !/^(?:\.|react$|react-native$)/.test(name));
    const ui = exportsOf('../../ui/package.json');
    expect(pieces).toContain('@12-apps/ui/utility/Draggable');
    expect(pieces.filter((name) => !('react-native' in (ui[name.replace('@12-apps/ui', '.')] ?? {})))).toEqual([]);
  });

  it('exports what the page does, less the call that wakes the sound of a browser', () => {
    const wakes = "export { unlockAttentionAudio } from './attention-sound';\n";
    const body = (file: string): string => source(file).replace(/^\/\*\*[\s\S]*?\*\/\n/, '');
    expect(body(WEB_ENTRY)).toContain(wakes);
    expect(body(ENTRY)).toBe(body(WEB_ENTRY).replace(wakes, ''));
  });
});

it('the guard bites on each escape', () => {
  expect(HTML_TAG.test('<section role="status">')).toBe(true);
  expect(HTML_TAG.test('Promise<boolean>')).toBe(false);
  expect(BROWSER.test('window.innerHeight')).toBe(true);
  for (const escape of ['<Box sx={{ p: 1 }}>', "from '@mui/material'", 'Platform.select({ web: 1 })']) {
    expect(STYLE_ESCAPE.test(escape)).toBe(true);
  }
});
/* eslint-enable test-flakiness/no-unmocked-fs */
