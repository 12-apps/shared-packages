/**
 * The store-chain port over the package's own routes (FUT-8315): the chain is
 * read from `GET /store-chain`, and a store's own role ("Só da <loja>") is
 * written through the existing `/roles` routes, at the `one_store` level. The
 * host only names its api base and transport.
 *
 * A refused read rejects with {@link RbacHttpError}, so a host can tell its
 * plan's 402 (an upsell) from a failure (the screen's retry).
 */
import type { NetworkRoleInput, NetworkRoleWriteResult } from '../network-team/roles-types';
import type { RbacResult, RbacTransport } from '../transport';

import type { StoreChainPort, StoreChainSnapshot } from './types';

const WIRE_LEVEL: Record<NetworkRoleInput['level'], string> = {
  stores: 'every_store',
  management: 'management',
  store: 'one_store',
};

function roleBody(input: NetworkRoleInput) {
  return {
    name: input.name,
    description: input.description,
    permissions: [...input.permissions],
    level: WIRE_LEVEL[input.level],
  };
}

function onName(body: unknown): boolean {
  const problems = (body as { problems?: unknown } | null)?.problems;
  return Array.isArray(problems) && problems.some((problem) => (problem as { path?: unknown })?.path === 'name');
}

function written(result: RbacResult<unknown>): NetworkRoleWriteResult {
  if (result.ok) return { ok: true };
  return onName(result.body) ? { ok: false, message: result.error, field: 'name' } : { ok: false, message: result.error };
}

export function createStoreChainPort(apiBase: string, transport: RbacTransport): StoreChainPort {
  const base = apiBase.replace(/\/$/, '');
  const role = (id: string) => `${base}/roles/${encodeURIComponent(id)}`;
  return {
    load: async () => (await transport.get<{ data: StoreChainSnapshot | null }>(`${base}/store-chain`)).data,
    createRole: async (input) => written(await transport.send(`${base}/roles`, 'POST', roleBody(input))),
    saveRole: async (roleId, input) => written(await transport.send(role(roleId), 'PATCH', roleBody(input))),
    deleteRole: async (roleId) => written(await transport.send(role(roleId), 'DELETE')),
  };
}
