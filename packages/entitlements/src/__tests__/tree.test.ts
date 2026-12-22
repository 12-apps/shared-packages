import { describe, expect, it } from 'vitest';

import { createEntitlements } from '../core/engine';
import { InheritedPlanMissingError } from '../core/errors';
import { resolveAll, resolveEntitlement } from '../core/resolve';
import { applyInheritedPlan } from '../core/tree';
import type {
  EntitlementCache,
  EntitlementSource,
  TenantEntitlementState,
  TenantTreePort,
} from '../core/types';
import { createMemoryCache, createMemorySource, type MemoryCache } from '../memory';
import { FEATURES, PLANS, type AppFeature } from './fixtures';

/**
 * A tree three levels deep below its root:
 *
 *   root ─ group-a ─ group-b ─ unit
 *        └ sibling
 *
 * plus an `outside` tenant in no tree. Built per call so nothing is shared.
 */
const BELOW: Record<string, string[]> = {
  root: ['group-a', 'group-b', 'unit', 'sibling'],
  'group-a': ['group-b', 'unit'],
  'group-b': ['unit'],
};
const ROOT_OF: Record<string, string> = {
  'group-a': 'root',
  'group-b': 'root',
  unit: 'root',
  sibling: 'root',
};

function memoryTree(): TenantTreePort & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    async rootOf(tenantId) {
      return ROOT_OF[tenantId] ?? null;
    },
    async descendantsOf(rootId) {
      reads.push(rootId);
      return BELOW[rootId] ?? [];
    },
  };
}

/** The root's plan layer, as a host's `load` would read it in one statement. */
const ROOT_LAYER = {
  plan: PLANS.get('network').entitlements,
  planKey: 'network',
  status: 'active' as const,
};

/** A unit whose OWN plan is the cheapest one: never to be read while inheriting. */
function unitState(
  inheritedPlan: TenantEntitlementState<AppFeature>['inheritedPlan'],
): TenantEntitlementState<AppFeature> {
  return {
    plan: PLANS.get('hobby').entitlements,
    planKey: 'hobby',
    status: 'suspended',
    ...(inheritedPlan === undefined ? {} : { inheritedPlan }),
  };
}

/**
 * A source that counts its reads, to pin one read per resolution. It reads the
 * record live, so a test can change what the host would answer next.
 */
function countingSource(
  states: Record<string, TenantEntitlementState<AppFeature>>,
): EntitlementSource<AppFeature> & { loads: string[] } {
  const loads: string[] = [];
  return {
    loads,
    async load(tenantId) {
      loads.push(tenantId);
      return states[tenantId] ?? { plan: {} };
    },
  };
}

function engineOver(
  states: Record<string, TenantEntitlementState<AppFeature>>,
  cache: EntitlementCache | null = null,
) {
  const source = countingSource(states);
  const tree = memoryTree();
  const engine = createEntitlements({ features: FEATURES, plans: PLANS, source, cache, tree });
  return { engine, source, tree };
}

describe('inheritedPlan: a tenant below a root resolves from the root plan layer', () => {
  it('present: the root plan, plan key and status replace the tenant own', async () => {
    const { engine } = engineOver({ unit: unitState(ROOT_LAYER) });

    const snapshot = await engine.toSnapshot('unit');
    expect(snapshot.planKey).toBe('network');
    expect(snapshot.status).toBe('active');
    // Granted only by the root's plan; the unit's own (hobby, suspended) would deny it.
    expect(snapshot.features['forecast.history'].enabled).toBe(true);
    expect(snapshot.features['stations.online'].limit).toBe('unlimited');
  });

  it('present: the tenant own overrides and settings still apply over the root plan', async () => {
    const { engine } = engineOver({
      unit: {
        ...unitState(ROOT_LAYER),
        overrides: { 'forecast.history': false, 'stations.online': 3 },
        settings: { 'alerts.webhook': false, 'calibration.review': true },
      },
    });

    const all = await engine.checkAll('unit');
    expect(all['forecast.history']).toMatchObject({ enabled: false, reason: 'not-entitled', requiredPlan: null });
    expect(all['stations.online'].limit).toBe(3);
    expect(all['alerts.webhook']).toMatchObject({ enabled: false, reason: 'disabled-by-tenant' });
    expect(all['calibration.review'].enabled).toBe(true);
  });

  it('present: the root status applies, so a restricted root restricts the tenant', async () => {
    const { engine } = engineOver({
      unit: { ...unitState({ ...ROOT_LAYER, status: 'restricted' }), status: 'active' },
    });

    expect((await engine.check('unit', 'alerts.webhook')).reason).toBe('restricted');
    expect((await engine.check('unit', 'readings.read')).enabled).toBe(true);
  });

  it('present without a status: reads active, never the tenant own status', async () => {
    const { engine } = engineOver({ unit: unitState({ plan: ROOT_LAYER.plan }) });

    const snapshot = await engine.toSnapshot('unit');
    expect(snapshot.status).toBe('active');
    expect(snapshot.planKey).toBeNull();
    expect(snapshot.features['forecast.history'].enabled).toBe(true);
  });

  it('absent: a standalone tenant resolves exactly as before', async () => {
    const standalone: TenantEntitlementState<AppFeature> = {
      plan: PLANS.get('station').entitlements,
      planKey: 'station',
      settings: { 'alerts.webhook': true },
    };
    const { engine } = engineOver({ outside: standalone });

    expect(await engine.toSnapshot('outside')).toEqual({
      tenantId: 'outside',
      status: 'active',
      planKey: 'station',
      features: resolveAll(FEATURES, standalone, PLANS),
    });
    expect(applyInheritedPlan(standalone)).toBe(standalone);
  });

  it('explicit null: a typed error, never the tenant own or a free plan', async () => {
    const { engine } = engineOver({ unit: unitState(null) });

    await expect(engine.check('unit', 'readings.read')).rejects.toBeInstanceOf(InheritedPlanMissingError);
    await expect(engine.toSnapshot('unit')).rejects.toMatchObject({
      name: 'InheritedPlanMissingError',
      tenantId: 'unit',
    });
    expect(() => resolveEntitlement('readings.read', FEATURES, unitState(null), PLANS)).toThrow(
      InheritedPlanMissingError,
    );
    expect(() => resolveAll(FEATURES, unitState(null), PLANS)).toThrow(InheritedPlanMissingError);
  });

  it('explicit null: the refusal is never cached, so the next read asks the source again', async () => {
    const cache = createMemoryCache();
    const { engine, source } = engineOver({ unit: unitState(null) }, cache);

    await expect(engine.check('unit', 'readings.read')).rejects.toThrow(InheritedPlanMissingError);
    await expect(engine.check('unit', 'readings.read')).rejects.toThrow(InheritedPlanMissingError);
    expect(cache.size()).toBe(0);
    expect(source.loads).toEqual(['unit', 'unit']);
  });

  it('reads the source once per resolution, never a second time for the root', async () => {
    const { engine, source, tree } = engineOver({ unit: unitState(ROOT_LAYER) });

    await engine.checkAll('unit');
    expect(source.loads).toEqual(['unit']);
    expect(tree.reads).toEqual([]);
  });

  it('serves the inherited layer from the cache too', async () => {
    const cache = createMemoryCache();
    const { engine, source } = engineOver({ unit: unitState(ROOT_LAYER) }, cache);

    await engine.check('unit', 'forecast.history');
    const second = await engine.check('unit', 'forecast.history');
    expect(second.enabled).toBe(true);
    expect(source.loads).toEqual(['unit']);
    expect(cache.hits()).toBe(1);
  });

  it('the engine load answers the folded state, without inheritedPlan', async () => {
    const { engine } = engineOver({ unit: unitState(ROOT_LAYER) });

    const state = await engine.load('unit');
    expect(state).toEqual({ plan: ROOT_LAYER.plan, planKey: 'network', status: 'active' });
    expect(state).not.toHaveProperty('inheritedPlan');
  });
});

/** Keys of a memory cache, by tenant, under the engine's default prefix. */
async function seed(cache: MemoryCache, ids: string[]): Promise<void> {
  for (const id of ids) await cache.set(`entitlements:${id}`, '{"plan":{}}');
}

async function cached(cache: MemoryCache, id: string): Promise<boolean> {
  const before = cache.hits();
  await cache.get(`entitlements:${id}`);
  return cache.hits() > before;
}

describe('invalidateSubtree: a root and everything below it, in one call', () => {
  it('drops every key at depth 3, the root too, and nothing outside the tree', async () => {
    const cache = createMemoryCache();
    await seed(cache, ['root', 'group-a', 'group-b', 'unit', 'sibling', 'outside']);
    const { engine, tree } = engineOver({}, cache);

    const result = await engine.invalidateSubtree('root');

    expect(result).toEqual({
      dropped: ['root', 'group-a', 'group-b', 'unit', 'sibling'],
      failed: [],
    });
    expect(tree.reads).toEqual(['root']);
    expect(cache.size()).toBe(1);
    expect(await cached(cache, 'outside')).toBe(true);
  });

  it('a subtree below a group drops that group and below, not its parent or sibling', async () => {
    const cache = createMemoryCache();
    await seed(cache, ['root', 'group-a', 'group-b', 'unit', 'sibling']);
    const { engine } = engineOver({}, cache);

    const result = await engine.invalidateSubtree('group-a');

    expect(result.dropped).toEqual(['group-a', 'group-b', 'unit']);
    expect(await cached(cache, 'root')).toBe(true);
    expect(await cached(cache, 'sibling')).toBe(true);
  });

  it('a tenant with nothing below drops its own key only', async () => {
    const cache = createMemoryCache();
    await seed(cache, ['outside']);
    const { engine } = engineOver({}, cache);

    expect(await engine.invalidateSubtree('outside')).toEqual({ dropped: ['outside'], failed: [] });
    expect(cache.size()).toBe(0);
  });

  it('uses the engine key prefix and drops a duplicated id once', async () => {
    const keys: string[] = [];
    const cache: EntitlementCache = {
      get: async () => null,
      set: async () => undefined,
      del: async (key) => {
        keys.push(key);
      },
    };
    const tree: TenantTreePort = {
      rootOf: async () => null,
      descendantsOf: async () => ['a', 'a', 'top'],
    };
    const engine = createEntitlements({
      features: FEATURES,
      source: createMemorySource<AppFeature>(),
      cache,
      tree,
      cacheKeyPrefix: 'ent-v2',
    });

    await engine.invalidateSubtree('top');
    expect(keys).toEqual(['ent-v2:top', 'ent-v2:a']);
  });

  it('one failing del does not stop the others, and the failed id is answered', async () => {
    const cache = createMemoryCache();
    await seed(cache, ['root', 'group-a', 'group-b', 'unit', 'sibling']);
    const refused = new Error('READONLY');
    const flaky: MemoryCache = {
      ...cache,
      del: (key) =>
        key === 'entitlements:group-b' ? Promise.reject(refused) : cache.del(key),
    };
    const { engine } = engineOver({}, flaky);

    const result = await engine.invalidateSubtree('root');

    expect(result.dropped).toEqual(['root', 'group-a', 'unit', 'sibling']);
    expect(result.failed).toEqual([{ tenantId: 'group-b', error: refused }]);
    expect(cache.size()).toBe(1);
    expect(await cached(cache, 'group-b')).toBe(true);
  });

  it('a descendantsOf failure surfaces, and nothing is dropped', async () => {
    const cache = createMemoryCache();
    await seed(cache, ['root', 'unit']);
    const tree: TenantTreePort = {
      rootOf: async () => null,
      descendantsOf: () => Promise.reject(new Error('tree unreachable')),
    };
    const engine = createEntitlements({
      features: FEATURES,
      source: createMemorySource<AppFeature>(),
      cache,
      tree,
    });

    await expect(engine.invalidateSubtree('root')).rejects.toThrow('tree unreachable');
    expect(cache.size()).toBe(2);
  });

  it('with no cache there is nothing to drop, and the tree is not read', async () => {
    const { engine, tree } = engineOver({}, null);

    expect(await engine.invalidateSubtree('root')).toEqual({ dropped: [], failed: [] });
    expect(tree.reads).toEqual([]);
  });

  it('an engine built without a tree port refuses, naming the port', async () => {
    const engine = createEntitlements({
      features: FEATURES,
      source: createMemorySource<AppFeature>(),
      cache: createMemoryCache(),
    });

    await expect(engine.invalidateSubtree('root')).rejects.toThrow(/TenantTreePort/);
  });

  it('after the drop, a unit reads the root new plan', async () => {
    const cache = createMemoryCache();
    const states: Record<string, TenantEntitlementState<AppFeature>> = {
      unit: unitState({ plan: PLANS.get('station').entitlements, planKey: 'station' }),
    };
    const { engine } = engineOver(states, cache);
    expect((await engine.check('unit', 'forecast.history')).enabled).toBe(false);

    // The root's plan changes: the host's source now answers the new layer.
    states.unit = unitState(ROOT_LAYER);
    expect((await engine.check('unit', 'forecast.history')).enabled).toBe(false); // stale

    await engine.invalidateSubtree('root');
    expect((await engine.check('unit', 'forecast.history')).enabled).toBe(true);
  });
});
