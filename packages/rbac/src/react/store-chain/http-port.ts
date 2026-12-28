/**
 * The store-chain port over the package's own routes (FUT-8315): the chain is
 * read from `GET /store-chain`, and a store's own role ("Só da <loja>") is
 * written through the existing `/roles` routes, at the `one_store` level. The
 * host only names its api base and transport.
 *
 * A refused read rejects with {@link RbacHttpError}, so a host can tell its
 * plan's 402 (an upsell) from a failure (the screen's retry). A write whose
 * answer never came back throws (the shared `writeResult`), so the screen
 * shows the lost answer and reads again.
 */
import { LEVEL_OF_PANEL } from '../../panel-level';
import { roleWriteResult as written } from '../network-team/role-write-result';
import type { NetworkRoleInput } from '../network-team/roles-types';
import type { NetworkErrorReporter } from '../network-team/types';
import type { RbacTransport } from '../transport';

import type { StoreChainPort, StoreChainSnapshot } from './types';

function roleBody(input: NetworkRoleInput) {
  return {
    name: input.name,
    description: input.description,
    permissions: [...input.permissions],
    level: LEVEL_OF_PANEL[input.level],
  };
}

export function createStoreChainPort(
  apiBase: string,
  transport: RbacTransport,
  options: { onError?: NetworkErrorReporter | undefined } = {},
): StoreChainPort {
  const base = apiBase.replace(/\/$/, '');
  const role = (id: string) => `${base}/roles/${encodeURIComponent(id)}`;
  return {
    onError: options.onError,
    load: async () => (await transport.get<{ data: StoreChainSnapshot | null }>(`${base}/store-chain`)).data,
    createRole: async (input) => written(await transport.send(`${base}/roles`, 'POST', roleBody(input))),
    saveRole: async (roleId, input) => written(await transport.send(role(roleId), 'PATCH', roleBody(input))),
    deleteRole: async (roleId) => written(await transport.send(role(roleId), 'DELETE')),
  };
}
