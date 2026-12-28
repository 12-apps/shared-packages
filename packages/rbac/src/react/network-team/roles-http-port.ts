/**
 * The network's Papéis port over the package's own `/network-roles` routes
 * (FUT-8315). The host only names its api base and transport.
 *
 * A failed read rejects with the transport's error; a refused write keeps the
 * server's sentence, on the name when the server put it there. A write that
 * got no answer (a dropped connection: no status) rejects too, so the screen
 * re-reads instead of showing a refusal: a network failure is not a refusal.
 */
import type { RbacTransport } from '../transport';

import { roleWriteResult } from './role-write-result';
import type { NetworkRoleInput, NetworkRolesPort, NetworkRolesSnapshot } from './roles-types';

/** The wire body of a write: a store's own role names its store, and only it does. */
function roleBody(input: NetworkRoleInput) {
  return {
    name: input.name,
    description: input.description,
    permissions: [...input.permissions],
    level: input.level,
    ...(input.level === 'store' && input.storeId !== undefined ? { storeId: input.storeId } : {}),
  };
}

export function createNetworkRolesPort(apiBase: string, transport: RbacTransport): NetworkRolesPort {
  const base = `${apiBase.replace(/\/$/, '')}/network-roles`;
  const role = (id: string) => `${base}/${encodeURIComponent(id)}`;
  return {
    load: async () => (await transport.get<{ data: NetworkRolesSnapshot }>(base)).data,
    createRole: async (input) => roleWriteResult(await transport.send(base, 'POST', roleBody(input))),
    saveRole: async (roleId, input) => roleWriteResult(await transport.send(role(roleId), 'PATCH', roleBody(input))),
    deleteRole: async (roleId) => roleWriteResult(await transport.send(role(roleId), 'DELETE')),
  };
}
