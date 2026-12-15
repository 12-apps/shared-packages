// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import * as full from '../index';
import * as portable from '../permissions';

/**
 * `@12-apps/rbac/react/permissions` (FUT-6984): the permission check a screen
 * on every device may import. Three promises: it answers like `./react` does,
 * it IS `./react`'s context (a host mounts one provider), and nothing it
 * imports reaches past `react` — the multi-device gate in a consumer reads the
 * `react-native` condition as the package's word for that.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

const withPermissions =
  (permissions: string[]) =>
  ({ children }: { children: ReactNode }) => (
    <full.RbacProvider permissions={permissions}>{children}</full.RbacProvider>
  );

describe('the portable permission entry', () => {
  it('re-exports the very provider, hooks and Can of @12-apps/rbac/react', () => {
    expect(portable.RbacProvider).toBe(full.RbacProvider);
    expect(portable.useCan).toBe(full.useCan);
    expect(portable.usePermission).toBe(full.usePermission);
    expect(portable.useRbacPermissions).toBe(full.useRbacPermissions);
    expect(portable.Can).toBe(full.Can);
  });

  it('exports nothing but the permission check', () => {
    expect(Object.keys(portable).sort()).toEqual([
      'Can',
      'RbacProvider',
      'useCan',
      'usePermission',
      'useRbacPermissions',
    ]);
  });

  it('usePermission reads a provider mounted from the full entry', () => {
    const wrapper = withPermissions(['orders:refund']);
    expect(renderHook(() => portable.usePermission('orders:refund'), { wrapper }).result.current).toBe(true);
    expect(renderHook(() => portable.usePermission('orders:void'), { wrapper }).result.current).toBe(false);
  });

  it('useCan answers each permission against the same set', () => {
    const { result } = renderHook(() => portable.useCan(), { wrapper: withPermissions(['a:read']) });
    expect(result.current('a:read')).toBe(true);
    expect(result.current('a:write')).toBe(false);
  });

  it('Can renders the children when granted and the fallback when not', () => {
    const { container } = render(
      <portable.RbacProvider permissions={['a:read']}>
        <p>
          <portable.Can permission="a:read">granted</portable.Can>
        </p>
        <p>
          <portable.Can permission="a:write" fallback="denied">
            hidden
          </portable.Can>
        </p>
      </portable.RbacProvider>,
    );
    expect(screen.getByText('granted')).toBeTruthy();
    expect(screen.getByText('denied')).toBeTruthy();
    expect(container.textContent).toBe('granteddenied');
  });

  it('usePermission outside a provider throws the same error as useCan', () => {
    expect(() => renderHook(() => portable.usePermission('a:read'))).toThrow(
      'useCan/<Can> must be used within an <RbacProvider>',
    );
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

/** Every bare specifier reached from `file` through its relative imports. */
function bareClosure(file: string, seen = new Set<string>()): Set<string> {
  const bare = new Set<string>();
  if (seen.has(file)) return bare;
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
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

describe('what the portable entry is allowed to reach', () => {
  it('imports react and nothing else: no MUI, no react-dom, no router, no sibling package', () => {
    const closure = bareClosure(join(pkgRoot, 'src/react/permissions.ts'));
    expect([...closure].sort()).toEqual(['react']);
  });

  it('declares a react-native condition, first, naming the same build as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/permissions'];
    expect(entry).toBeDefined();
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
    expect(entry?.default).toBe('./dist/react/permissions.js');
  });

  it('is built: tsup names the entry the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/permissions': 'src/react/permissions.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
