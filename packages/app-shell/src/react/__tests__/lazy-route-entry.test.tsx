// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, screen } from '@testing-library/react';
import { Component, Suspense, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lazyRoute as fromReact } from '../index';
import { lazyRoute as web } from '../lazy-route';
import { lazyRoute as native } from '../lazy-route.native';

/**
 * `@12-apps/app-shell/react/lazy-route` (FUT-6802): `lazyRoute` for a screen
 * on every device. The web build is the one `./react` exports, stale-chunk
 * recovery and all; the native build is React's `lazy` alone, because Metro
 * ships one bundle with no chunk to go stale and no document to reload.
 */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

class Catch extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  override render() {
    return this.state.error === null ? this.props.children : `caught: ${this.state.error}`;
  }
}

const mount = (Page: ReturnType<typeof native>) =>
  render(
    <Catch>
      <Suspense fallback="loading">
        <Page />
      </Suspense>
    </Catch>,
  );

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('the lazy-route entry', () => {
  it('on the web is the very lazyRoute of @12-apps/app-shell/react', () => {
    expect(web).toBe(fromReact);
  });

  it('on native renders what the loader resolves', async () => {
    const Page = native(async () => ({ default: () => <>loaded page</> }));
    mount(Page);
    expect(await screen.findByText('loaded page')).toBeTruthy();
  });

  it('on native hands a stale-looking chunk failure to the boundary: no reload, no storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const failure = new Error('Failed to fetch dynamically imported module: /assets/page-Ab12.js');
    const Page = native(() => Promise.reject(failure));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mount(Page);
    expect(await screen.findByText(`caught: ${failure.message}`)).toBeTruthy();
    expect(setItem).not.toHaveBeenCalled();
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

function bareSpecifiers(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');
}

describe('what the native lazy-route build is allowed to reach', () => {
  it('imports react and nothing else', () => {
    const file = join(pkgRoot, 'src/react/lazy-route.native.ts');
    expect(existsSync(file)).toBe(true);
    expect(bareSpecifiers(file)).toEqual(['react']);
  });

  it('declares a react-native condition, first, naming the native build', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/lazy-route'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({
      types: './dist/react/lazy-route.native.d.ts',
      default: './dist/react/lazy-route.native.js',
    });
    expect(entry?.default).toBe('./dist/react/lazy-route.js');
  });

  it('is built: tsup names both builds the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/lazy-route': 'src/react/lazy-route.ts'");
    expect(tsup).toContain("'react/lazy-route.native': 'src/react/lazy-route.native.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
