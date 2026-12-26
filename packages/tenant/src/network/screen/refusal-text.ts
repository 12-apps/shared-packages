/**
 * The words for a refusal the network endpoints answered: by the problem's
 * code, else by the status. Pure, so the switcher's read (on the web and on a
 * device) and the panels share it.
 */
import type { TenantNetworkProblem } from '../client-types';
import type { TenantNetworkRefusalCopy } from './copy';

const BY_CODE: ReadonlyMap<string, keyof TenantNetworkRefusalCopy> = new Map([
  ['forbidden', 'forbidden'],
  ['other-network', 'forbidden'],
  ['unknown-place', 'gone'],
  ['address-taken', 'nameTaken'],
  ['code-taken', 'codeTaken'],
  ['cycle', 'badParent'],
  ['not-a-group', 'badParent'],
  ['kind', 'badParent'],
  ['moved', 'changed'],
  ['has-units', 'hasUnits'],
]);

function byStatus(status: number): keyof TenantNetworkRefusalCopy {
  if (status === 403) return 'forbidden';
  if (status === 404) return 'gone';
  return status >= 500 || status === 0 ? 'failed' : 'invalid';
}

/** The words for a refusal: by its code, else by the status. */
export function refusalText(
  copy: { readonly refusals: TenantNetworkRefusalCopy },
  answer: { readonly status: number; readonly problems: readonly TenantNetworkProblem[] },
  problem?: TenantNetworkProblem,
): string {
  const code = problem?.code ?? answer.problems[0]?.code;
  const key = code === undefined ? byStatus(answer.status) : (BY_CODE.get(code) ?? 'invalid');
  return copy.refusals[key];
}
