/**
 * The network team port over the package's own routes (FUT-8315): the team is
 * read from `GET /network-team`, a person's accesses are written to
 * `/network-team/accesses` and every invite act to `/network-team/invites`,
 * one act per call. The host only names its api base and transport, the same
 * two the store-chain port and the store team screen take.
 *
 * A refused read rejects with the transport's error ({@link RbacHttpError}, or
 * the host transport's own), so a host tells the root plan's 402 (an upsell)
 * from a failure (the screen's retry); its 404, a place in no network,
 * resolves to null, read from any error's numeric `status` ({@link httpStatusOf}).
 * A refused write resolves with the server's sentence; a write whose answer
 * never came back throws, so the screen shows the lost answer and reads again.
 */
import { httpStatusOf, type RbacResult, type RbacTransport } from '../transport';

import { applyAccessChanges } from './accesses';
import type {
  NetworkAccess,
  NetworkTeamPort,
  NetworkTeamSnapshot,
  NetworkTeamWriteResult,
} from './types';
import { writeResult } from './write-result';

/** One place's roles as the wire's `{ place, role }` rows. */
const placeRoles = (placeId: string, roles: readonly string[]) => roles.map((role) => ({ place: placeId, role }));

const wireAccesses = (accesses: readonly NetworkAccess[]) => accesses.flatMap((a) => placeRoles(a.placeId, a.roles));

function written(result: RbacResult<unknown>): NetworkTeamWriteResult {
  return writeResult(result, (refusal) => ({ ok: false as const, message: refusal.error }));
}

/**
 * The team read. Its 404 is the answer for a place in no network (the server's
 * `readTree`): final, so it resolves to null rather than reject as a failure
 * the screen would offer to retry (FUT-8315).
 */
async function readTeam(transport: RbacTransport, path: string): Promise<NetworkTeamSnapshot | null> {
  try {
    return (await transport.get<{ data: NetworkTeamSnapshot }>(path)).data;
  } catch (error) {
    if (httpStatusOf(error) === 404) return null;
    throw error;
  }
}

export function createNetworkTeamPort(apiBase: string, transport: RbacTransport): NetworkTeamPort {
  const base = `${apiBase.replace(/\/$/, '')}/network-team`;
  let last: NetworkTeamSnapshot | null = null;
  const invites = async (row: Record<string, unknown>) =>
    written(await transport.send(`${base}/invites`, 'POST', { invites: [row] }));

  return {
    load: async () => {
      last = await readTeam(transport, base);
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
    saveInvite: async (inviteId, changes) => {
      // The wire's `edit` takes the WHOLE set, built from the last read: an
      // invite that read never held is not overwritten blind, the screen
      // reads again (as for a lost answer).
      const current = last?.invites.find((invite) => invite.id === inviteId)?.accesses;
      if (!current) throw new Error(`invite ${inviteId} is not in the last read`);
      return invites({ op: 'edit', inviteId, accesses: wireAccesses(applyAccessChanges(current, changes)) });
    },
    resendInvite: (inviteId) => invites({ op: 'resend', inviteId }),
    cancelInvite: (inviteId) => invites({ op: 'cancel', inviteId }),
  };
}
