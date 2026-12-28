/**
 * A role write's answer as the Papéis panels take it (FUT-8315): the server's
 * sentence, on the name field when the server put a problem there. Shared by
 * the store-chain port and the network-roles port, and mapped through the
 * package's one `writeResult`, so a write with no answer throws the lost
 * answer in both.
 */
import type { RbacResult } from '../transport';

import type { NetworkRoleWriteResult } from './roles-types';
import { writeResult } from './write-result';

function onName(body: unknown): boolean {
  const problems = (body as { problems?: unknown } | null)?.problems;
  return Array.isArray(problems) && problems.some((problem) => (problem as { path?: unknown })?.path === 'name');
}

export function roleWriteResult(result: RbacResult<unknown>): NetworkRoleWriteResult {
  return writeResult(result, (refusal): NetworkRoleWriteResult =>
    onName(refusal.body) ? { ok: false, message: refusal.error, field: 'name' } : { ok: false, message: refusal.error },
  );
}
