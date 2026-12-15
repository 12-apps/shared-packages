import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as api from '../api';
import * as root from '../index';

/**
 * `@12-apps/app-shell/api` (FUT-6802): the JSON API client a screen on every
 * device may import. Three promises: it IS the root's client (one `ApiError`
 * class, so `instanceof` holds across entries), it exports nothing more, and
 * nothing it imports reaches the stale-chunk recovery or any package: a
 * consumer's multi-device gate reads the `react-native` condition as the
 * package's word for that.
 */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('the portable api entry', () => {
  it('re-exports the very client, error class, result helper and path helpers of the root', () => {
    expect(api.ApiError).toBe(root.ApiError);
    expect(api.apiFetch).toBe(root.apiFetch);
    expect(api.restResult).toBe(root.restResult);
    expect(api.joinApiPath).toBe(root.joinApiPath);
    expect(api.stripTrailingSlashes).toBe(root.stripTrailingSlashes);
    expect(api.REST_RESULT_FALLBACKS).toBe(root.REST_RESULT_FALLBACKS);
  });

  it('an error thrown through it is an ApiError of the root entry', () => {
    expect(new api.ApiError(402, { error: 'plan' })).toBeInstanceOf(root.ApiError);
  });

  it('exports nothing but the API client', () => {
    expect(Object.keys(api).sort()).toEqual([
      'ApiError',
      'EN_US_REST_RESULT_FALLBACKS',
      'PT_BR_REST_RESULT_FALLBACKS',
      'REST_RESULT_FALLBACKS',
      'apiFetch',
      'joinApiPath',
      'restResult',
      'stripTrailingSlashes',
    ]);
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

/** Every module reached from `file` through relative imports, and every bare specifier. */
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

describe('what the portable api entry is allowed to reach', () => {
  it('imports no package and never the stale-chunk recovery', () => {
    const reached = closure(join(pkgRoot, 'src/api.ts'));
    expect([...reached.bare]).toEqual([]);
    const names = [...reached.files].map((f) => f.slice(pkgRoot.length + 1)).sort();
    expect(names).toEqual([
      'src/api.ts',
      'src/core/api.ts',
      'src/core/en-US.ts',
      'src/core/locales.ts',
      'src/core/paths.ts',
      'src/core/pt-BR.ts',
      'src/core/rest-result.ts',
    ]);
  });

  it('declares a react-native condition, first, naming the same build as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./api'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
    expect(entry?.default).toBe('./dist/api/index.js');
  });

  it('is built: tsup names the entry the exports map points at, with splitting on', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'api/index': 'src/api.ts'");
    expect(tsup).toMatch(/^\s*splitting: true,/m);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
