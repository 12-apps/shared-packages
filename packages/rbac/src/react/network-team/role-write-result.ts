/**
 * A role write's answer as the Papéis panels take it (FUT-8315): the server's
 * sentence, on the name field when the server put a problem there. Shared by
 * the store-chain port and the network-roles port.
 */
import type { RbacResult } from '../transport';

import type { NetworkRoleWriteResult } from './roles-types';

function onName(body: unknown): boolean {
  const problems = (body as { problems?: unknown } | null)?.problems;
  return Array.isArray(problems) && problems.some((problem) => (problem as { path?: unknown })?.path === 'name');
}

export function roleWriteResult(result: RbacResult<unknown>): NetworkRoleWriteResult {
  if (result.ok) return { ok: true };
  return onName(result.body) ? { ok: false, message: result.error, field: 'name' } : { ok: false, message: result.error };
}
