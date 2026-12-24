import { applyAccessChanges } from './accesses';
import type {
  NetworkTeamPort,
  NetworkTeamSnapshot,
  NetworkTeamWriteResult,
} from './types';

/**
 * An in-memory {@link NetworkTeamPort}, for tests, stories and a harness page
 * until the host's endpoints exist. Every write is one act on a copy of the
 * snapshot; `refuse` answers a write with a refusal sentence instead,
 * `fail` throws, as a request that never came back, and `loseAnswer` applies
 * the write and then throws, as an answer lost on the way back.
 */
export interface MemoryNetworkTeamPortOptions {
  /** Today, for an invite sent or resent. */
  now?: () => Date;
  /** Days an invite holds. */
  inviteDays?: number;
}

export interface MemoryNetworkTeamPort extends NetworkTeamPort {
  /** The data as the writes left it. */
  current(): NetworkTeamSnapshot;
  /** The next write is refused with this sentence. */
  refuseNext(message: string): void;
  /** The next write throws, as a lost answer. */
  failNext(): void;
  /** The next write applies, then throws: the server did it, the answer never came. */
  loseNextAnswer(): void;
}

const DAY_MS = 86_400_000;

export function createMemoryNetworkTeamPort(
  seed: NetworkTeamSnapshot,
  options: MemoryNetworkTeamPortOptions = {},
): MemoryNetworkTeamPort {
  const now = options.now ?? (() => new Date());
  const term = (options.inviteDays ?? 7) * DAY_MS;
  let data: NetworkTeamSnapshot = structuredClone(seed);
  let pending: { kind: 'refuse'; message: string } | { kind: 'fail' } | { kind: 'lose' } | null = null;
  let serial = 0;

  const write = async (apply: () => void): Promise<NetworkTeamWriteResult> => {
    const next = pending;
    pending = null;
    if (next?.kind === 'fail') throw new Error('network');
    if (next?.kind === 'refuse') return { ok: false, message: next.message };
    apply();
    if (next?.kind === 'lose') throw new Error('network');
    return { ok: true };
  };
  const stamp = (): { sentAt: string; expiresAt: string; expired: false } => ({
    sentAt: now().toISOString(),
    expiresAt: new Date(now().getTime() + term).toISOString(),
    expired: false,
  });

  return {
    current: () => structuredClone(data),
    refuseNext: (message) => {
      pending = { kind: 'refuse', message };
    },
    failNext: () => {
      pending = { kind: 'fail' };
    },
    loseNextAnswer: () => {
      pending = { kind: 'lose' };
    },
    load: async () => structuredClone(data),
    saveAccesses: (userId, changes) =>
      write(() => {
        data = {
          ...data,
          people: data.people.map((person) =>
            person.userId === userId ? { ...person, accesses: applyAccessChanges(person.accesses, changes) } : person,
          ),
        };
      }),
    invite: (email, accesses) =>
      write(() => {
        serial += 1;
        const invite = { id: `invite-new-${serial}`, email, accesses: [...accesses], ...stamp() };
        data = { ...data, invites: [...data.invites, invite] };
      }),
    saveInvite: (inviteId, changes) =>
      write(() => {
        data = {
          ...data,
          invites: data.invites.map((invite) =>
            invite.id === inviteId ? { ...invite, accesses: applyAccessChanges(invite.accesses, changes) } : invite,
          ),
        };
      }),
    resendInvite: (inviteId) =>
      write(() => {
        data = {
          ...data,
          invites: data.invites.map((invite) => (invite.id === inviteId ? { ...invite, ...stamp() } : invite)),
        };
      }),
    cancelInvite: (inviteId) =>
      write(() => {
        data = { ...data, invites: data.invites.filter((invite) => invite.id !== inviteId) };
      }),
  };
}
