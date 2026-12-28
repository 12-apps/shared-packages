import { describe, expect, it } from 'vitest';

import {
  inviteAccesses,
  inviteExpired,
  networkInviteHolders,
  readNetworkInvites,
  type NetworkInviteRecord,
} from '../network-invites';

const NOW_MS = Date.parse('2026-12-23T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const TZ = 'America/Sao_Paulo';

function invite(over: Partial<NetworkInviteRecord> & { id: string }): NetworkInviteRecord {
  return {
    clientId: 'S1',
    email: `${over.id}@example.com`,
    sentAt: new Date(NOW_MS),
    expiresAt: new Date(NOW_MS + 7 * DAY),
    invitedBy: null,
    role: null,
    customRoles: [],
    accesses: [],
    ...over,
  };
}

describe('inviteAccesses — the access rows, else the invite at its own store (R2-1)', () => {
  it('reads the access rows when there are any, and ignores the own-store columns', () => {
    const record = invite({
      id: 'a',
      role: 'ADMIN',
      accesses: [
        { scope: 'org:G', roles: ['Gerente regional', 'Gerente regional'] },
        { scope: 'S3', roles: ['Gerente'] },
      ],
    });
    expect(inviteAccesses(record)).toEqual([
      { scope: 'org:G', roles: ['Gerente regional'] },
      { scope: 'S3', roles: ['Gerente'] },
    ]);
  });

  it('reads an invite with no access row as one access at its store, role first, each name once', () => {
    expect(inviteAccesses(invite({ id: 'a', role: 'ADMIN', customRoles: ['Caixa', 'ADMIN'] }))).toEqual([
      { scope: 'S1', roles: ['ADMIN', 'Caixa'] },
    ]);
    expect(inviteAccesses(invite({ id: 'b', customRoles: ['Caixa'] }))).toEqual([{ scope: 'S1', roles: ['Caixa'] }]);
  });

  it('an invite with no access row and no role gives nothing', () => {
    expect(inviteAccesses(invite({ id: 'a' }))).toEqual([]);
  });
});

describe('readNetworkInvites — state, order (E-Q3) and search', () => {
  it('an invite past its term is expired; one with no term never expires', () => {
    expect(inviteExpired({ expiresAt: new Date(NOW_MS) }, new Date(NOW_MS))).toBe(true);
    expect(inviteExpired({ expiresAt: new Date(NOW_MS + 1) }, new Date(NOW_MS))).toBe(false);
    expect(inviteExpired({ expiresAt: null }, new Date(NOW_MS))).toBe(false);
  });

  it('lists expired first, then the newest sent, then the e-mail A-Z', () => {
    const records = [
      invite({ id: 'old', sentAt: new Date(NOW_MS - 3 * DAY) }),
      invite({ id: 'b', email: 'b@example.com' }),
      invite({ id: 'a', email: 'a@example.com' }),
      invite({ id: 'gone', sentAt: new Date(NOW_MS - 9 * DAY), expiresAt: new Date(NOW_MS - 2 * DAY) }),
    ];
    const views = readNetworkInvites(records, { now: new Date(NOW_MS), timeZone: TZ });
    expect(views.map((view) => [view.id, view.expired])).toEqual([
      ['gone', true],
      ['a', false],
      ['b', false],
      ['old', false],
    ]);
  });

  it("same shown day in the store's time zone: by e-mail A-Z, whatever the hour (E-Q3)", () => {
    const records = [
      // 23/12 13:00 and 09:00 in São Paulo: one day, so the e-mail decides.
      invite({ id: 'z', email: 'z@example.com', sentAt: new Date(Date.parse('2026-12-23T16:00:00Z')) }),
      invite({ id: 'a', email: 'a@example.com', sentAt: new Date(Date.parse('2026-12-23T12:00:00Z')) }),
      // 02:00 UTC on 23/12 is still 22/12 (23:00) in São Paulo: an older day.
      invite({ id: 'eve', email: 'aa@example.com', sentAt: new Date(Date.parse('2026-12-23T02:00:00Z')) }),
    ];
    expect(readNetworkInvites(records, { now: new Date(NOW_MS), timeZone: TZ }).map((view) => view.id)).toEqual(['a', 'z', 'eve']);
  });

  it('keeps the invites whose e-mail holds the search, case-insensitive (FUT-8314)', () => {
    const records = [invite({ id: 'x', email: 'Nina@Example.com' }), invite({ id: 'y', email: 'joao@example.com' })];
    expect(readNetworkInvites(records, { now: new Date(NOW_MS), search: ' NINA ', timeZone: TZ }).map((view) => view.id)).toEqual(['x']);
    expect(readNetworkInvites(records, { now: new Date(NOW_MS), search: '', timeZone: TZ })).toHaveLength(2);
  });
});

describe('networkInviteHolders — every place an invite gives a role at', () => {
  it('answers one holder per access, a legacy invite at its own store', () => {
    const records = [
      invite({ id: 'n', accesses: [{ scope: 'org:G', roles: ['Gerente regional'] }, { scope: 'S3', roles: ['Gerente'] }] }),
      invite({ id: 'l', clientId: 'S2', customRoles: ['Caixa'] }),
    ];
    expect(networkInviteHolders(records)).toEqual([
      { email: 'n@example.com', scope: 'org:G', roleNames: ['Gerente regional'] },
      { email: 'n@example.com', scope: 'S3', roleNames: ['Gerente'] },
      { email: 'l@example.com', scope: 'S2', roleNames: ['Caixa'] },
    ]);
  });
});
