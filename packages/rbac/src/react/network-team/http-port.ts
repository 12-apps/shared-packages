/**
 * The network team port over the package's own routes (FUT-8315): the team is
 * read from `GET /network-team`, a person's accesses are written to
 * `/network-team/accesses` and every invite act to `/network-team/invites`,
 * one act per call. The host only names its api base and transport, the same
 * two the store-chain port and the store team screen take.
 *
 * A refused read rejects with the transport's {@link RbacHttpError}, so a host
 * tells the root plan's 402 (an upsell) from a failure (the screen's retry).
 * A refused write resolves with the server's sentence.
 */
import type { RbacResult, RbacTransport } from '../transport';

import type {
  NetworkAccess,
  NetworkAccessChange,
  NetworkTeamPort,
  NetworkTeamSnapshot,
  NetworkTeamWriteResult,
} from './types';

/** One place's roles as the wire's `{ place, role }` rows. */
const placeRoles = (placeId: string, roles: readonly string[]) => roles.map((role) => ({ place: placeId, role }));

const wireAccesses = (accesses: readonly NetworkAccess[]) => accesses.flatMap((a) => placeRoles(a.placeId, a.roles));

/**
 * An invite's whole set after `changes`: the wire's `edit` takes the FULL
 * accesses, the screen hands over only what changed. A place left with no
 * role is dropped.
 */
export function editedAccesses(current: readonly NetworkAccess[], changes: readonly NetworkAccessChange[]): NetworkAccess[] {
  const byPlace = new Map(current.map((access) => [access.placeId, new Set(access.roles)]));
  for (const change of changes) {
    const roles = byPlace.get(change.placeId) ?? new Set<string>();
    for (const role of change.revoke) roles.delete(role);
    for (const role of change.grant) roles.add(role);
    byPlace.set(change.placeId, roles);
  }
  return [...byPlace].filter(([, roles]) => roles.size > 0).map(([placeId, roles]) => ({ placeId, roles: [...roles] }));
}

function written(result: RbacResult<unknown>): NetworkTeamWriteResult {
  return result.ok ? { ok: true } : { ok: false, message: result.error };
}

export function createNetworkTeamPort(apiBase: string, transport: RbacTransport): NetworkTeamPort {
  const base = `${apiBase.replace(/\/$/, '')}/network-team`;
  let last: NetworkTeamSnapshot | null = null;
  const invites = async (row: Record<string, unknown>) =>
    written(await transport.send(`${base}/invites`, 'POST', { invites: [row] }));

  return {
    load: async () => {
      last = (await transport.get<{ data: NetworkTeamSnapshot }>(base)).data;
      return last;
    },
    saveAccesses: async (userId, changes) =>
      written(
        await transport.send(`${base}/accesses`, 'POST', {
          people: [
            {
              userId,
              grant: changes.flatMap((c) => placeRoles(c.placeId, c.grant)),
              revoke: changes.flatMap((c) => placeRoles(c.placeId, c.revoke)),
            },
          ],
        }),
      ),
    invite: (email, accesses) => invites({ op: 'send', email, accesses: wireAccesses(accesses) }),
    saveInvite: (inviteId, changes) => {
      const current = last?.invites.find((invite) => invite.id === inviteId)?.accesses ?? [];
      return invites({ op: 'edit', inviteId, accesses: wireAccesses(editedAccesses(current, changes)) });
    },
    resendInvite: (inviteId) => invites({ op: 'resend', inviteId }),
    cancelInvite: (inviteId) => invites({ op: 'cancel', inviteId }),
  };
}
