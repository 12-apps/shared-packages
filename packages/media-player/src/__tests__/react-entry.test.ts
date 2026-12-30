import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { builtPackage, closure, exportsOf } from './built-package';

/**
 * `./react` is a screen for every device (FUT-9438): its BUILT files draw nothing but
 * `@12-apps/ui` and read nothing of a browser, the way a consumer's multi-device gate asks.
 * And the server half stays apart: the main entry loads neither React nor `@12-apps/ui`.
 */
const built = builtPackage('react-entry');

const HTML_ELEMENT = /<[a-z][\w-]*[\s>/]|\b(?:jsxs?|createElement)\(\s*["'][a-z]/;
const BROWSER_GLOBAL = /(?<![\w$.])(?:document|window|navigator|location|getComputedStyle|matchMedia|(?:Resize|Mutation|Intersection)Observer|HTML\w*Element)(?![\w$])/;

/** The other packages `file` reaches. */
const packagesOf = (file: string): string[] => [...closure(file).keys()].filter((name) => !name.startsWith(built.out)).sort();

describe('the built ./react entry', () => {
  beforeAll(built.build, 60_000);
  afterAll(built.remove);

  it.each(['default', 'react-native'] as const)('draws only with @12-apps/ui and reads no browser global (%s)', (condition) => {
    const entry = built.entryFile('./react', condition);
    expect(packagesOf(entry)).toEqual(['@12-apps/ui/media/MediaStage', 'react', 'react/jsx-runtime']);
    const code = [...closure(entry).values()].join('\n');
    expect(code).toContain('MediaStage');
    expect(code).not.toMatch(HTML_ELEMENT);
    expect(code).not.toMatch(BROWSER_GLOBAL);
  });

  it('stands on an entry of @12-apps/ui that has a native build of its own', () => {
    const entry = exportsOf(join(built.root, '..', 'ui'))['./media/MediaStage'];
    expect(entry?.['react-native']?.default).toBe('./dist/native/media/MediaStage.js');
    expect(entry?.default).toBe('./dist/media/MediaStage.js');
  });

  it.each(['.', './youtube-url'])('leaves %s with no package to load: no React, no @12-apps/ui', (subpath) => {
    expect(packagesOf(built.entryFile(subpath))).toEqual([]);
  });
});
