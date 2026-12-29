/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (the toast sources and package.json) and never write: the
   assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * `@12-apps/notifications/toast` is the call a screen on ANY device makes
 * (FUT-6984): `toast.success(...)` raises into the queue, and each host draws
 * it with its own host component. So the entry declares a `react-native`
 * condition — naming the same build, there is nothing to swap — and these
 * tests hold what that promise rests on: the queue imports nothing at all.
 */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Every bare specifier reached from `file` through its relative imports. */
function bareClosure(file: string, seen = new Set<string>()): Set<string> {
  const bare = new Set<string>();
  if (seen.has(file)) return bare;
  seen.add(file);
  for (const match of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
    const spec = match[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) for (const s of bareClosure(next, seen)) bare.add(s);
  }
  return bare;
}

describe('the toast queue entry runs on every device', () => {
  it('imports no package at all: no React, no DOM renderer, no MUI', () => {
    expect([...bareClosure(join(pkgRoot, 'src/toast/index.ts'))]).toEqual([]);
  });

  it('declares a react-native condition, first, naming the same build as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./toast'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
  });

  it('gives the React host a native build of its own, first, which reaches no web renderer', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./toast/react'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({
      types: './dist/toast/react/index.native.d.ts',
      default: './dist/toast/react/index.native.js',
    });
    expect([...bareClosure(join(pkgRoot, 'src/toast/react/index.native.ts'))].sort()).toEqual([
      '@12-apps/ui/feedback/ToastLayer',
      'react',
    ]);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
