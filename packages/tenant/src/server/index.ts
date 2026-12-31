/**
 * `@12-apps/tenant/server` — the backend factory.
 *
 * `createApiTenant` takes the WHOLE config: the status set, the ids, the copy
 * packs and the tenant port, every one required. It validates them before it
 * returns, so a host missing a piece fails when it boots, with the missing key
 * named (`TenantConfigError`), instead of adopting somebody else's values.
 *
 * Framework-neutral, the report-builder doctrine: routes are plain
 * descriptors and `@12-apps/tenant/hono` mounts them. This slice ships the
 * shape, the validation, the readings and the transaction-bound status move;
 * the lifecycle, the purge and the export add their routes and behaviour on
 * top of the same config.
 */
import type { TenantCoreConfig } from '../config';
import { createReadings, frozenCopy, type DeepReadonly, type TenantReadings } from '../core';
import type { TenantPort, TenantRecord, TenantTreePort } from '../port';
import { createTenantSlugs, type KeptMemory, type TenantSlugPort, type TenantSlugRecord, type TenantSlugs } from '../slugs';
import { createTenantTree, type TenantTree } from '../tree';
import {
  createTenantInheritance,
  type TenantInheritance,
  type TenantInheritanceConfig,
} from '../inherit';
import { TenantConfigError, validateCoreConfig, validatePort, validateSlugs, validateTreePort } from '../validate';
import { createTenantLifecycle, type TenantLifecycle, type TenantLifecycleConfig } from '../lifecycle';

export * from '../lifecycle';
export * from '../purge';
import {
  createApiTenantDomains,
  validateDomains,
  type ApiTenantDomains,
  type TenantDomainsServerConfig,
} from '../domains/server';

export { TenantConfigError } from '../validate';
export {
  EVERY_SCOPE,
  TENANT_SLUG_PORT_METHODS,
  createKeptMemory,
  createKeptSlugs,
  createSlugResolver,
  createTenantSlugs,
  type KeptMemory,
  type KeptMemoryErrorEvent,
  type KeptMemoryOptions,
  type KeptReadOptions,
  type KeptSlugs,
  type TenantChangeHandlers,
  type TenantChangeListener,
  type TenantSlugLookup,
  type TenantSlugParent,
  type TenantSlugPort,
  type TenantSlugRecord,
  type TenantSlugResolver,
  type TenantSlugs,
} from '../slugs';
export {
  TENANT_DOMAIN_PORT_METHODS,
  TENANT_DOMAIN_QUOTA_METHODS,
  TENANT_DOMAIN_RESOLVER_METHODS,
  createApiTenantDomains,
  createDnsChecks,
  createTenantDomains,
  createTlsAsk,
  validateDomains,
  type ApiTenantDomains,
  type TenantDomainAnswer,
  type TenantDomainCheckOutcome,
  type TenantDomainContext,
  type TenantDomainDnsChecks,
  type TenantDomainDnsChecksConfig,
  type TenantDomainDnsChecksWithOwnership,
  type TenantDomainOutcome,
  type TenantDomainOwnership,
  type TenantDomainPort,
  type TenantDomainQuota,
  type TenantDomainResolver,
  type TenantDomainResult,
  type TenantDomains,
  type TenantDomainsConfig,
  type TenantDomainsServerConfig,
  type TenantDomainTls,
  type TenantDomainTlsAnswer,
  type TenantDomainTlsConfig,
  type TxtPresence,
} from '../domains/server';

/** Slug resolution's config: the host's slug port and its kept memory. */
export interface TenantSlugsConfig<R extends TenantSlugRecord = TenantSlugRecord> {
  port: TenantSlugPort<R>;
  /** One memory per channel per process (`createKeptMemory`). */
  memory: KeptMemory;
}

/** A framework-neutral route: the Hono adapter mounts each one as given. */
export interface TenantRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Relative to wherever the host mounts the package. */
  path: string;
  handler(request: Request): Promise<Response>;
}

/**
 * Everything `createApiTenant` needs. Nothing is optional but the tenant tree,
 * slug resolution, the lifecycle and custom domains, opt-in features: give
 * `tree`, `slugs`, `lifecycle` or `domains` and every one of its members is required.
 */
export interface TenantServerConfig<
  S extends string = string,
  Tx = unknown,
  R extends TenantSlugRecord = TenantSlugRecord,
>
  extends TenantCoreConfig<S> {
  /** The host's tenant row, reached only through this port. */
  port: TenantPort<S, Tx>;
  /**
   * The tenant tree's port (a tenant under a parent, any depth). Left out, the
   * host has no tree and `tenant.tree` is absent.
   */
  tree?: TenantTreePort<Tx>;
  /**
   * Slug resolution (kept slugs, the resolution cache). Left out, the host
   * resolves slugs itself and `tenant.slugs` is absent.
   */
  slugs?: TenantSlugsConfig<R>;
  /**
   * The closing lifecycle (close, reopen, the sweep). Left out, the host runs
   * its own and `tenant.lifecycle` is absent. Given, the port's `bySlug` and
   * `byId` MUST return each tenant's `name`.
   */
  lifecycle?: TenantLifecycleConfig<S, Tx>;
  /**
   * Custom domains (the host's domain port, its quota, the DNS checks' resolver,
   * targets and TXT prefix, the TLS ask). Left out, `tenant.domains` is absent.
   */
  domains?: TenantDomainsServerConfig<Tx>;
  /**
   * Inheritance down the tree (values followed or overridden per field,
   * switches per place, kept values, the preview). Needs `tree`; left out,
   * `tenant.inheritance` is absent.
   */
  inheritance?: Omit<TenantInheritanceConfig<unknown, Tx>, 'tree'>;
}

export interface ApiTenant<S extends string = string, Tx = unknown, R extends TenantSlugRecord = TenantSlugRecord>
  extends TenantReadings<S> {
  /** The validated config's data parts (statuses, ids, copy), deep-frozen copies. */
  config: DeepReadonly<TenantCoreConfig<S>>;
  /** The host's tenant port, as given. */
  port: TenantPort<S, Tx>;
  /** The tenant tree, read and moved through `config.tree`; absent when none was given. */
  tree?: TenantTree<Tx>;
  /** Slug resolution through `config.slugs`; absent when none was given. */
  slugs?: TenantSlugs<R>;
  /** The closing lifecycle through `config.lifecycle`; absent when none was given. */
  lifecycle?: TenantLifecycle<S>;
  /** Custom domains through `config.domains`; absent when none was given. */
  domains?: ApiTenantDomains;
  /** Inheritance through `config.inheritance` over `tree`; absent when none was given. */
  inheritance?: TenantInheritance<unknown, Tx>;
  /** The package's routes, in mount order. None yet: the lifecycle slice adds them. */
  routes: readonly TenantRoute[];
  /** The tenant, read through the port, on `tx` when given. */
  byId(id: string, tx?: Tx): Promise<TenantRecord<S> | null>;
  /**
   * Move the tenant's status from `from` to `to` on the CALLER's transaction:
   * true when it moved. Both must be statuses of the host's set; the port's
   * compare-and-set runs on `tx`, so a later refusal in the same transaction
   * rolls the move back.
   */
  setStatusIf(id: string, from: S, to: S, tx: Tx): Promise<boolean>;
}

/** `tenant.tree` when a tree port is given, and `tenant.inheritance` over it when `inheritance` is. */
function treeAndInheritance<Tx>(config: {
  tree?: TenantTreePort<Tx>;
  inheritance?: Omit<TenantInheritanceConfig<unknown, Tx>, 'tree'>;
}): { tree?: TenantTree<Tx>; inheritance?: TenantInheritance<unknown, Tx> } {
  const { inheritance } = config;
  if (config.tree === undefined) {
    if (inheritance !== undefined) {
      throw new TenantConfigError('inheritance', 'needs tree: inheritance runs down the tenant tree');
    }
    return {};
  }
  const tree = createTenantTree(config.tree);
  if (inheritance === undefined) return { tree };
  // createTenantInheritance validates the config (and names a wrong key) at startup.
  return { tree, inheritance: createTenantInheritance({ ...inheritance, tree }) };
}

export function createApiTenant<S extends string, Tx = unknown, R extends TenantSlugRecord = TenantSlugRecord>(
  config: TenantServerConfig<S, Tx, R>,
): ApiTenant<S, Tx, R> {
  validateCoreConfig(config);
  validatePort((config as { port?: unknown }).port);
  const treePort = (config as { tree?: unknown }).tree;
  if (treePort !== undefined) validateTreePort(treePort);
  const slugs = (config as { slugs?: unknown }).slugs;
  if (slugs !== undefined) validateSlugs(slugs);
  const domains = (config as { domains?: unknown }).domains;
  if (domains !== undefined) validateDomains(domains);
  const treeParts = treeAndInheritance(config);
  const data = frozenCopy({ statuses: config.statuses, ids: config.ids, copy: config.copy });
  const known = new Set<string>(data.statuses.all);
  const { port } = config;
  const tenant: ApiTenant<S, Tx, R> = {
    ...createReadings(data),
    config: data,
    port,
    ...treeParts,
    ...(config.slugs === undefined ? {} : { slugs: createTenantSlugs(config.slugs) }),
    ...(config.domains === undefined ? {} : { domains: createApiTenantDomains(config.domains) }),
    routes: Object.freeze([]),
    byId: (id, tx) => port.byId(id, tx),
    setStatusIf: (id, from, to, tx) => {
      for (const [key, status] of [['from', from], ['to', to]] as const) {
        if (!known.has(status)) {
          return Promise.reject(
            new RangeError(`@12-apps/tenant: setStatusIf "${key}" is "${status}", which statuses.all does not list.`),
          );
        }
      }
      return port.setStatusIf(id, from, to, tx);
    },
  };
  if (config.lifecycle === undefined) return tenant;
  // Validated by the factory, before anything is returned.
  return { ...tenant, lifecycle: createTenantLifecycle(tenant, config.lifecycle) };
}
