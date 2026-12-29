import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as nativeRecovery from '../core/chunk-recovery.native';
import * as root from '../index';
import * as nativeRoot from '../index.native';

/**
 * `@12-apps/app-shell` on React Native (FUT-7154): the root entry's
 * `react-native` build. Three promises: it exports every name the web root
 * does, each the very same binding except the stale-chunk recovery's; its
 * recovery runs a loader and hands back what it settles with, touching no
 * `window`, storage or history; and nothing it imports reaches the web
 * recovery, the web index or any package but one entry,
 * `@12-apps/ui/tokens/color` (FUT-8227). This file runs in the node
 * environment, with no `window` at all: a native export that read one while
 * these cases run would throw here.
 *
 * The search for browser globals follows this package's own files, through
 * their relative imports, and stops at the package border: it does not open
 * that entry. `@12-apps/ui`'s `color-entry.test.ts` holds that the entry
 * imports nothing, and does not look for globals either. The two files behind
 * it, `color.ts` and `contrast.core.ts`, are arithmetic and read none.
 */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** The names whose native build differs from the web one. */
function recoveryNames(): string[] {
  return ['clearFreshReloadParam', 'loadRouteChunk', 'reloadOntoCurrentBuild'];
}

describe('the native root entry', () => {
  it('exports every name the web root exports, and nothing more', () => {
    expect(Object.keys(nativeRoot).sort()).toEqual(Object.keys(root).sort());
  });

  it('is the very same binding for every name but the recovery', () => {
    const recovery = recoveryNames();
    const shared = Object.keys(root).filter((name) => !recovery.includes(name));
    for (const name of shared) {
      expect(nativeRoot[name as keyof typeof nativeRoot], name).toBe(root[name as keyof typeof root]);
    }
  });

  it('carries the native recovery, not the web one', () => {
    for (const name of recoveryNames()) {
      expect(nativeRoot[name as keyof typeof nativeRoot], name).toBe(
        nativeRecovery[name as keyof typeof nativeRecovery],
      );
      expect(nativeRoot[name as keyof typeof nativeRoot], name).not.toBe(root[name as keyof typeof root]);
    }
  });

  it('an error thrown through it is an ApiError of the web root', () => {
    expect(new nativeRoot.ApiError(402, { error: 'plan' })).toBeInstanceOf(root.ApiError);
  });

  it('reads chunk failures the way the web root does', () => {
    expect(nativeRoot.FRESH_RELOAD_PARAM).toBe(root.FRESH_RELOAD_PARAM);
    const stale = new Error('Failed to fetch dynamically imported module: /assets/page-Ab12.js');
    expect(nativeRoot.isChunkLoadError(stale)).toBe(true);
    expect(nativeRoot.isChunkLoadError(new TypeError('x is undefined'))).toBe(false);
  });
});

describe('the native stale-chunk recovery', () => {
  it('has no window to read: the environment is node', () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
  });

  it('settles with what the loader resolves', async () => {
    const page = { default: 'page' };
    await expect(nativeRoot.loadRouteChunk(async () => page)).resolves.toBe(page);
  });

  it('hands a stale-looking chunk failure back untouched: no reload to wait on', async () => {
    const failure = new Error('Failed to fetch dynamically imported module: /assets/page-Ab12.js');
    await expect(nativeRoot.loadRouteChunk(() => Promise.reject(failure))).rejects.toBe(failure);
  });

  it('hands any other failure back untouched', async () => {
    const failure = new TypeError('Cannot read properties of undefined');
    await expect(nativeRoot.loadRouteChunk(() => Promise.reject(failure))).rejects.toBe(failure);
  });

  it('turns a loader that throws instead of rejecting into a rejection', async () => {
    const failure = new Error('thrown, not rejected');
    const pending = nativeRoot.loadRouteChunk(() => {
      throw failure;
    });
    await expect(pending).rejects.toBe(failure);
  });

  it('reloads nothing and cleans nothing', () => {
    expect(nativeRoot.reloadOntoCurrentBuild()).toBeUndefined();
    expect(nativeRoot.clearFreshReloadParam()).toBeUndefined();
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

/** Every module reached from `file` through relative imports and re-exports, and every bare specifier. */
function closure(file: string, seen = new Set<string>(), bare = new Set<string>()): { files: Set<string>; bare: Set<string> } {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  for (const match of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
    const spec = match[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) closure(next, seen, bare);
  }
  return { files: seen, bare };
}

/** The source with its comments removed, so a docstring naming `window` does not count. */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const BROWSER_GLOBAL = /\b(window|document|sessionStorage|localStorage|history|location|navigator)\b/;

describe('what the native root entry is allowed to reach', () => {
  const reached = closure(join(pkgRoot, 'src/index.native.ts'));
  const names = [...reached.files].map((f) => f.slice(pkgRoot.length + 1)).sort();

  it('imports no package but the contrast formula, and never the web recovery or the web index', () => {
    // Safe on a device and with no framework: that entry of `@12-apps/ui` imports nothing at all, which the
    // package's own `color-entry.test.ts` holds. Any other package here still fails.
    expect([...reached.bare]).toEqual(['@12-apps/ui/tokens/color']);
    expect(names).toContain('src/core/chunk-recovery.native.ts');
    expect(names).not.toContain('src/core/chunk-recovery.ts');
    expect(names).not.toContain('src/index.ts');
  });

  it('reads no browser global in any module it reaches', () => {
    const offenders = [...reached.files]
      .filter((f) => BROWSER_GLOBAL.test(code(f)))
      .map((f) => f.slice(pkgRoot.length + 1));
    expect(offenders).toEqual([]);
  });

  it('the guard bites: the web recovery reads them', () => {
    expect(BROWSER_GLOBAL.test(code(join(pkgRoot, 'src/core/chunk-recovery.ts')))).toBe(true);
  });

  it('declares a react-native condition on the root, first, naming the native build', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['.'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({
      types: './dist/index.native.d.ts',
      default: './dist/index.native.js',
    });
    expect(entry?.types).toBe('./dist/index.d.ts');
    expect(entry?.default).toBe('./dist/index.js');
  });

  it('is built: tsup names both root builds, with splitting on', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("index: 'src/index.ts'");
    expect(tsup).toContain("'index.native': 'src/index.native.ts'");
    expect(tsup).toMatch(/^\s*splitting: true,/m);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
