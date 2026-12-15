// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import type { EntitlementSnapshot } from '../../core/types';
import * as full from '../index';
import * as portable from '../entitlements';

/**
 * `@12-apps/entitlements/react/entitlements` (FUT-6802): the entitlement check
 * a screen on every device may import. Three promises: it answers like
 * `./react` does, it IS `./react`'s context (a host mounts one provider), and
 * nothing it imports reaches past `react` and the pure core: a consumer's
 * multi-device gate reads the `react-native` condition as the package's word
 * for that.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

type F = 'screens' | 'exports';

const SNAPSHOT: EntitlementSnapshot<F> = {
  tenantId: 't1',
  status: 'active',
  planKey: 'plus',
  features: {
    screens: { feature: 'screens', enabled: true, reason: 'enabled', policy: 'disable', limit: 3, requiredPlan: null },
    exports: { feature: 'exports', enabled: false, reason: 'not-entitled', policy: 'hide', limit: null, requiredPlan: 'pro' },
  },
};

const fromFullEntry = ({ children }: { children: ReactNode }) => (
  <full.EntitlementsProvider<F> snapshot={SNAPSHOT}>{children}</full.EntitlementsProvider>
);

describe('the portable entitlement entry', () => {
  it('re-exports the very provider, hooks and gates of @12-apps/entitlements/react', () => {
    expect(portable.EntitlementsProvider).toBe(full.EntitlementsProvider);
    expect(portable.useEntitlement).toBe(full.useEntitlement);
    expect(portable.useEntitlementSnapshot).toBe(full.useEntitlementSnapshot);
    expect(portable.useIsEntitled).toBe(full.useIsEntitled);
    expect(portable.useQuota).toBe(full.useQuota);
    expect(portable.useUpsell).toBe(full.useUpsell);
    expect(portable.Entitled).toBe(full.Entitled);
    expect(portable.Locked).toBe(full.Locked);
  });

  it('exports nothing but the entitlement check', () => {
    expect(Object.keys(portable).sort()).toEqual([
      'Entitled',
      'EntitlementsProvider',
      'Locked',
      'useEntitlement',
      'useEntitlementSnapshot',
      'useIsEntitled',
      'useQuota',
      'useUpsell',
    ]);
  });

  it('useEntitlement reads a provider mounted from the full entry, limit included', () => {
    const { result } = renderHook(() => portable.useEntitlement<F>('screens'), { wrapper: fromFullEntry });
    expect(result.current).toMatchObject({ enabled: true, limit: 3 });
    expect(renderHook(() => portable.useIsEntitled('exports'), { wrapper: fromFullEntry }).result.current).toBe(false);
  });

  it('Entitled renders the children when usable and the fallback when not', () => {
    const { container } = render(
      <portable.EntitlementsProvider<F> snapshot={SNAPSHOT}>
        <portable.Entitled feature="screens">on</portable.Entitled>|
        <portable.Entitled feature="exports" fallback="off">
          hidden
        </portable.Entitled>
      </portable.EntitlementsProvider>,
    );
    expect(container.textContent).toBe('on|off');
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources and package.json) and never write: the
   assertion IS about what is on disk, so a mocked filesystem would prove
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
    const closure = bareClosure(join(pkgRoot, 'src/react/entitlements.ts'));
    expect([...closure].sort()).toEqual(['react']);
  });

  it('declares a react-native condition, first, naming the same file as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/entitlements'];
    expect(entry).toBeDefined();
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toBe(entry?.default);
    expect(entry?.default).toBe('./src/react/entitlements.ts');
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
