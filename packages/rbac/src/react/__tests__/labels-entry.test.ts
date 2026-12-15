import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as full from '../index';
import * as portable from '../labels-entry';

/**
 * `@12-apps/rbac/react/labels` (FUT-6996): the role and permission label
 * composer a screen on every device may import. Three promises: it IS
 * `./react`'s `createRbacLabels`, it answers like it, and nothing it imports
 * reaches any package (not even `react`): a consumer's multi-device gate reads
 * the `react-native` condition as the package's word for that.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

describe('the portable labels entry', () => {
  it('re-exports the very createRbacLabels of @12-apps/rbac/react', () => {
    expect(portable.createRbacLabels).toBe(full.createRbacLabels);
  });

  it('exports nothing but the label composer', () => {
    expect(Object.keys(portable)).toEqual(['createRbacLabels']);
  });

  it('labels a role, a domain and a permission from the vocabulary, and falls back to the raw text', () => {
    const labels = portable.createRbacLabels({
      roles: { WAITER: 'Garçom' },
      domains: { orders: 'Pedidos' },
      actions: { refund: 'Estornar' },
      scopes: { all: 'todos' },
      permissions: { 'orders:void': 'Cancelar pedido' },
    });
    expect(labels.roleLabel('WAITER')).toBe('Garçom');
    expect(labels.roleLabel('CUSTOM_ROLE')).toBe('CUSTOM_ROLE');
    expect(labels.domainLabel('orders')).toBe('Pedidos');
    expect(labels.domainLabel('kitchen')).toBe('kitchen');
    expect(labels.permissionActionLabel('orders:refund:all')).toBe('Estornar (todos)');
    expect(labels.permissionActionLabel('orders:void')).toBe('Cancelar pedido');
    expect(labels.permissionActionLabel('orders:print')).toBe('print');
  });

  it('answers like the full entry for the same vocabulary', () => {
    const vocabulary = { roles: { OWNER: 'Dono' }, actions: { read: 'Ver' } };
    const a = portable.createRbacLabels(vocabulary);
    const b = full.createRbacLabels(vocabulary);
    for (const role of ['OWNER', 'STAFF']) expect(a.roleLabel(role)).toBe(b.roleLabel(role));
    expect(a.permissionActionLabel('orders:read')).toBe(b.permissionActionLabel('orders:read'));
  });

  it('works with no vocabulary at all', () => {
    const labels = portable.createRbacLabels();
    expect(labels.roleLabel('OWNER')).toBe('OWNER');
    expect(labels.permissionActionLabel('orders:read')).toBe('read');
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
    const next = ['.ts', '.tsx', '/index.ts'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) closure(next, seen, bare);
  }
  return { files: seen, bare };
}

describe('what the portable labels entry is allowed to reach', () => {
  it('imports no package: no react-dom, no MUI, not even react', () => {
    expect([...closure(join(pkgRoot, 'src/react/labels-entry.ts')).bare]).toEqual([]);
  });

  it('declares a react-native condition, first, naming the same build as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/labels'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
    expect(entry?.default).toBe('./dist/react/labels.js');
  });

  it('is built: tsup names the entry the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/labels': 'src/react/labels-entry.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
