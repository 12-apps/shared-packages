import { describe, expect, it } from 'vitest';

import {
  inviteAccesses,
  inviteExpired,
  networkInviteHolders,
  readNetworkInvites,
  type NetworkInviteRecord,
} from '../network-invites';

const NOW = new Date('2026-12-23T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function invite(over: Partial<NetworkInviteRecord> & { id: string }): NetworkInviteRecord {
  return {
    clientId: 'S1',
    email: `${over.id}@example.com`,
    sentAt: NOW,
    expiresAt: new Date(NOW.getTime() + 7 * DAY),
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
    expect(inviteExpired({ expiresAt: NOW }, NOW)).toBe(true);
    expect(inviteExpired({ expiresAt: new Date(NOW.getTime() + 1) }, NOW)).toBe(false);
    expect(inviteExpired({ expiresAt: null }, NOW)).toBe(false);
  });

  it('lists expired first, then the newest sent, then the e-mail A-Z', () => {
    const records = [
      invite({ id: 'old', sentAt: new Date(NOW.getTime() - 3 * DAY) }),
      invite({ id: 'b', email: 'b@example.com' }),
      invite({ id: 'a', email: 'a@example.com' }),
      invite({ id: 'gone', sentAt: new Date(NOW.getTime() - 9 * DAY), expiresAt: new Date(NOW.getTime() - 2 * DAY) }),
    ];
    const views = readNetworkInvites(records, { now: NOW });
    expect(views.map((view) => [view.id, view.expired])).toEqual([
      ['gone', true],
      ['a', false],
      ['b', false],
      ['old', false],
    ]);
  });

  it('keeps the invites whose e-mail holds the search, case-insensitive (FUT-8314)', () => {
    const records = [invite({ id: 'x', email: 'Nina@Example.com' }), invite({ id: 'y', email: 'joao@example.com' })];
    expect(readNetworkInvites(records, { now: NOW, search: ' NINA ' }).map((view) => view.id)).toEqual(['x']);
    expect(readNetworkInvites(records, { now: NOW, search: '' })).toHaveLength(2);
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
