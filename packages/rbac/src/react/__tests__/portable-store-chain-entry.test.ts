import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, expectTypeOf, it } from 'vitest';

import * as full from '../index';
import * as portable from '../store-chain-entry';
import type { RbacResult, RbacTransport, StoreChainPlanLock } from '../store-chain-entry';
import type { StoreChainPlanLock as FullStoreChainPlanLock } from '../index';

/**
 * `@12-apps/rbac/react/store-chain` (FUT-8315): a store's network port and its
 * copy, for a host screen that runs on every device. Three promises: its
 * values ARE `./react`'s, the port reads and writes over the transport it is
 * given, and nothing it imports by value reaches a package but data packs: a
 * consumer's multi-device gate reads the `react-native` condition as the
 * package's word for that.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

describe('the portable store-chain entry', () => {
  it('re-exports the very port factory and copy packs of @12-apps/rbac/react', () => {
    expect(portable.createStoreChainPort).toBe(full.createStoreChainPort);
    expect(portable.PT_BR_STORE_CHAIN_COPY).toBe(full.PT_BR_STORE_CHAIN_COPY);
    expect(portable.EN_US_STORE_CHAIN_COPY).toBe(full.EN_US_STORE_CHAIN_COPY);
  });

  it('exports nothing but the port factory and the two copy packs', () => {
    expect(Object.keys(portable).sort()).toEqual(['EN_US_STORE_CHAIN_COPY', 'PT_BR_STORE_CHAIN_COPY', 'createStoreChainPort']);
  });

  it("names the type of the options' planLock, the same StoreChainPlanLock as ./react's", () => {
    expectTypeOf<StoreChainPlanLock<string>>().toEqualTypeOf<FullStoreChainPlanLock<string>>();
    expectTypeOf<portable.StoreChainOptions['planLock']>().toEqualTypeOf<StoreChainPlanLock | undefined>();
  });

  it('builds a port that reads the store chain through the transport it is given', async () => {
    const paths: string[] = [];
    const transport: RbacTransport = {
      get: async <T>(path: string): Promise<T> => {
        paths.push(path);
        return { data: null } as T;
      },
      send: async <T>(): Promise<RbacResult<T>> => ({ ok: false, error: 'not called' }),
    };
    await expect(portable.createStoreChainPort('/api/rbac/', transport).load()).resolves.toBeNull();
    expect(paths).toEqual(['/api/rbac/store-chain']);
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts) and never write:
   the assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

/** A whole-statement type import or export, which the compiler erases. */
const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]/;

/** Every module reached at run time from `file`, and every bare specifier it imports by value. */
function valueClosure(file: string, seen = new Set<string>(), bare = new Map<string, string>()) {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+['"][^'"]+['"]/gms)) {
    const statement = match[0];
    if (TYPE_ONLY.test(statement)) continue;
    const spec = SPECIFIER.exec(statement)?.[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.set(spec, relative(pkgRoot, file));
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx', '/index.ts'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) valueClosure(next, seen, bare);
  }
  return { files: seen, bare };
}

describe('what the portable store-chain entry reaches at run time', () => {
  const { files, bare } = valueClosure(join(pkgRoot, 'src/react/store-chain-entry.ts'));

  it('reaches no .tsx, so no screen of ./react comes along', () => {
    expect([...files].filter((f) => f.endsWith('.tsx')).map((f) => relative(pkgRoot, f))).toEqual([]);
  });

  /**
   * The packages it may take values from: the ui locale packs and forms-core's
   * messages, all plain constants with one build for every device (which is why
   * they carry no `react-native` condition). Pinned below to stay data.
   */
  const DATA_PACKS: Record<string, string> = {
    '@12-apps/ui/pt-BR': '../ui/src/pt-BR.ts',
    '@12-apps/ui/en-US': '../ui/src/en-US.ts',
    '@12-apps/forms-core': '../forms-core/src/index.ts',
  };

  it('imports by value only data packs, and no other package', () => {
    expect([...bare.keys()].filter((name) => !(name in DATA_PACKS))).toEqual([]);
  });

  it('takes from a data pack only data: the packs import no package by value', () => {
    for (const [name, file] of Object.entries(DATA_PACKS)) {
      expect([...valueClosure(join(pkgRoot, file)).bare.keys()], name).toEqual([]);
    }
  });
});

describe('the store-chain entry in the package', () => {
  it('declares a react-native condition, first, naming the same build as default', () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    const entry = pkg.exports['./react/store-chain'];
    expect(Object.keys(entry ?? {})[0]).toBe('react-native');
    expect(entry?.['react-native']).toEqual({ types: entry?.types, default: entry?.default });
    expect(entry?.default).toBe('./dist/react/store-chain.js');
  });

  it('is built: tsup names the entry the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/store-chain': 'src/react/store-chain-entry.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
