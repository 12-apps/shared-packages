import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build, type Options } from 'tsup';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * `./youtube-url` runs where there is no browser: nothing its BUILT file imports names a browser
 * global. The source cannot show it, because the bundler decides which modules share a chunk (the
 * parser once shared one with the stall timer, which reads `document`).
 *
 * The package's real `tsup.config.ts` runs, into a temporary directory and without the
 * declarations, and each entry is found through the `exports` of `package.json`.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Under `node_modules`, so Vitest hands the built files to Node as they are, as a host would load them.
const out = mkdtempSync(join(root, 'node_modules', '.youtube-url-entry-'));

// The built files and the manifest are what is under test.
// eslint-disable-next-line test-flakiness/no-unmocked-fs
const read = (file: string): string => readFileSync(file, 'utf8');

/** The built file a subpath of the package resolves to. */
function entryFile(subpath: string): string {
  const { exports } = JSON.parse(read(join(root, 'package.json'))) as { exports: Record<string, { default: string } | undefined> };
  const target = exports[subpath]?.default;
  if (target === undefined) throw new Error(`package.json exports no ${subpath}`);
  return join(out, relative('dist', target));
}

const SPECIFIER = /(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g;

/** `file` and every file it reaches, with its code; a bare specifier is kept by name, with no code. */
function closure(file: string, seen = new Map<string, string>()): Map<string, string> {
  if (seen.has(file)) return seen;
  const code = read(file).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  seen.set(file, code);
  for (const [, specifier = ''] of code.matchAll(SPECIFIER)) {
    if (specifier.startsWith('.')) closure(join(dirname(file), specifier), seen);
    else seen.set(specifier, '');
  }
  return seen;
}

/** The files `subpath` reaches that name a browser global. */
const browserFiles = (subpath: string): string[] =>
  [...closure(entryFile(subpath))].filter(([, code]) => /\b(?:document|window|navigator)\b/.test(code)).map(([file]) => file);

const load = (subpath: string): Promise<Record<string, unknown>> =>
  import(/* @vite-ignore */ pathToFileURL(entryFile(subpath)).href) as Promise<Record<string, unknown>>;

describe('the built ./youtube-url entry', () => {
  beforeAll(async () => {
    const configPath = join(root, 'tsup.config.ts');
    const { default: config } = (await import(/* @vite-ignore */ configPath)) as { default: Options };
    await build({ ...config, config: false, outDir: out, dts: false, silent: true });
  }, 60_000);

  // The temporary directory this file made for the build.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('reaches no file that names document, window or navigator, and no other package', () => {
    expect(browserFiles('./youtube-url')).toEqual([]);
    expect([...closure(entryFile('./youtube-url')).keys()].filter((file) => !file.startsWith(out))).toEqual([]);
  });

  it('is told apart from the main entry, whose guard does read the page', () => {
    expect(browserFiles('.')).not.toEqual([]);
  });

  it('exports the parser alone, the very function the main entry exports', async () => {
    const entry = await load('./youtube-url');
    const main = await load('.');
    expect(Object.keys(entry)).toEqual(['parseYouTubeUrl']);
    expect(entry.parseYouTubeUrl).toBe(main.parseYouTubeUrl);
  });
});
