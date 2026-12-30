import { pathToFileURL } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { builtPackage, closure } from './built-package';

/**
 * `./youtube-url` runs where there is no browser: nothing its BUILT file imports names a browser
 * global. The source cannot show it, because the bundler decides which modules share a chunk (the
 * parser once shared one with the stall timer, which reads `document`).
 */

const { entryFile, ...built } = builtPackage('youtube-url-entry');

/** The files `subpath` reaches that name a browser global. */
const browserFiles = (subpath: string): string[] =>
  [...closure(entryFile(subpath))].filter(([, code]) => /\b(?:document|window|navigator)\b/.test(code)).map(([file]) => file);

const load = (subpath: string): Promise<Record<string, unknown>> =>
  import(/* @vite-ignore */ pathToFileURL(entryFile(subpath)).href) as Promise<Record<string, unknown>>;

describe('the built ./youtube-url entry', () => {
  beforeAll(built.build, 60_000);
  afterAll(built.remove);

  it('reaches no file that names document, window or navigator, and no other package', () => {
    expect(browserFiles('./youtube-url')).toEqual([]);
    expect([...closure(entryFile('./youtube-url')).keys()].filter((file) => !file.startsWith(built.out))).toEqual([]);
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
