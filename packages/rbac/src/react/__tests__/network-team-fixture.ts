import type { NetworkInvite, NetworkTeamSnapshot } from '../network-team/types';

/**
 * A small network for the Equipe da rede tests: the root, two groups, three
 * stores, the three role levels, four people and five invites.
 */

const invite = (
  id: string,
  email: string,
  sentAt: string,
  placeId: string,
  roles: string[],
  expired = false,
): NetworkInvite => ({
  id,
  email,
  sentAt: `${sentAt}T12:00:00.000Z`,
  expiresAt: `${sentAt.slice(0, 8)}${String(Number(sentAt.slice(8)) + 7).padStart(2, '0')}T12:00:00.000Z`,
  expired,
  accesses: [{ placeId, roles }],
});

export function networkTeamSeed(): NetworkTeamSnapshot {
  return {
    places: [
      { id: 'net', name: 'Rede Sabor', parentId: null, kind: 'network' },
      { id: 'bh', name: 'Belo Horizonte', parentId: 'net', kind: 'group' },
      { id: 'savassi', name: 'Savassi', parentId: 'bh', kind: 'store' },
      { id: 'lourdes', name: 'Lourdes', parentId: 'bh', kind: 'store' },
      { id: 'sp', name: 'São Paulo', parentId: 'net', kind: 'group' },
      { id: 'pinheiros', name: 'Pinheiros', parentId: 'sp', kind: 'store' },
    ],
    roles: [
      { name: 'owner', label: 'Proprietário', level: 'management' },
      { name: 'admin', label: 'Administrador', level: 'management' },
      { name: 'manager', label: 'Gerente', level: 'stores' },
      { name: 'waiter', label: 'Garçom', level: 'stores' },
      { name: 'courier', label: 'Entregador', level: 'stores', onlyAtStore: true },
      { name: 'sommelier', label: 'Sommelier', level: 'store', storeId: 'savassi' },
    ],
    people: [
      { userId: 'u-ana', name: 'Ana Lima', email: 'ana@sabor.com', accesses: [{ placeId: 'net', roles: ['admin'] }] },
      {
        userId: 'u-marina',
        name: 'Marina Duarte',
        email: 'marina@sabor.com',
        accesses: [{ placeId: 'bh', roles: ['manager'] }],
      },
      {
        userId: 'u-tomas',
        name: 'Tomás Reis',
        email: 'tomas@sabor.com',
        accesses: [
          { placeId: 'savassi', roles: ['waiter', 'sommelier'] },
          { placeId: 'pinheiros', roles: ['waiter'] },
        ],
      },
      {
        userId: 'u-bruno',
        name: 'Bruno Costa',
        email: 'bruno@sabor.com',
        accesses: [{ placeId: 'lourdes', roles: ['courier'] }],
      },
    ],
    invites: [
      invite('i-1', 'carla@sabor.com', '2026-12-10', 'savassi', ['waiter']),
      invite('i-2', 'davi@sabor.com', '2026-12-01', 'lourdes', ['waiter'], true),
      invite('i-3', 'eva@sabor.com', '2026-12-15', 'pinheiros', ['manager']),
      invite('i-4', 'fabio@sabor.com', '2026-12-15', 'savassi', ['waiter']),
      invite('i-5', 'gil@sabor.com', '2026-12-12', 'bh', ['manager']),
    ],
    viewer: { managePlaceIds: ['net'], grantableRoles: ['admin', 'manager', 'waiter', 'courier', 'sommelier'] },
  };
}
