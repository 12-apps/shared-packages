import { PT_BR_STORE_CHAIN_COPY, type StoreChainOptions, type StoreChainSnapshot } from '@12-apps/rbac/react';

/**
 * The store screens of a store in a network (FUT-8314), over an in-memory port:
 * the network endpoints (FUT-8301, FUT-8305) do not exist yet. Off by default,
 * so the page is the single store's; `rede=1` in the hash's query turns it on.
 * The roster under "Da loja" is still the backend's: `chef-1` is in both.
 */

const holder = (key: string, label: string) => ({ key, label, placeId: 'harness', invite: false });

type Role = StoreChainSnapshot['roles'][number];

const role = (name: string, label: string, level: Role['level'], permissions: string[]): Role => ({
  id: name,
  name,
  label,
  description: null,
  system: true,
  owner: false,
  level,
  permissions,
  holders: [],
});

let roles: Role[] = [
  { ...role('DIRECTOR', 'Direção', 'management', []), owner: true, permissions: '*' },
  role('HEAD_LIBRARIAN', 'Bibliotecário-chefe', 'management', ['titles:read:all', 'team:manage']),
  role('BRANCH_LEAD', 'Líder de unidade', 'stores', ['titles:read:all', 'loans:read:all', 'desk:open']),
  { ...role('CLERK', 'Atendente', 'stores', ['titles:read:all', 'loans:create']), holders: [holder('waiter-1', 'Bruno Carvalho')] },
  role('CONSERVATOR', 'Restaurador', 'stores', ['copies:read', 'repairs:update']),
  {
    ...role('monitor', 'Monitor de sala', 'store', ['titles:read:all', 'authors:read']),
    system: false,
    storeId: 'harness',
    holders: [holder('chef-1', 'Camila Barbosa')],
  },
];

let serial = 0;

const snapshot = (): StoreChainSnapshot => ({
  storeId: 'harness',
  places: [
    { id: 'net', name: 'Rede Acervo', parentId: null, kind: 'network' },
    { id: 'bh', name: 'Belo Horizonte', parentId: 'net', kind: 'group' },
    { id: 'harness', name: 'Savassi', parentId: 'bh', kind: 'store' },
  ],
  roles,
  viewer: { permissions: '*' },
  people: [
    { userId: 'u-rui', name: 'Rui Prado', email: 'rui@harness.dev', accesses: [{ placeId: 'net', roles: ['HEAD_LIBRARIAN'] }] },
    { userId: 'chef-1', name: 'Camila Barbosa', email: 'camila@harness.dev', accesses: [{ placeId: 'bh', roles: ['BRANCH_LEAD'] }] },
    { userId: 'u-marina', name: 'Marina Duarte', email: 'marina@harness.dev', accesses: [{ placeId: 'bh', roles: ['CLERK'] }] },
  ],
  elsewhere: ['chef-1'],
  rolesContact: 'Ana Ribeiro',
});

export function harnessStoreChain(inNetwork: boolean): StoreChainOptions {
  return {
    copy: PT_BR_STORE_CHAIN_COPY,
    defaultPermissions: ['titles:read:all'],
    // The panel closes and the list reads again; this page has no toast to show.
    notify: () => undefined,
    port: {
      load: () => Promise.resolve(inNetwork ? snapshot() : null),
      createRole: (input) => {
        serial += 1;
        const created = role(`store-${serial}`, input.name, input.level, [...input.permissions]);
        roles = [...roles, { ...created, system: false, description: input.description, storeId: input.storeId }];
        return Promise.resolve({ ok: true });
      },
      saveRole: (roleId, input) => {
        roles = roles.map((entry) =>
          entry.id === roleId
            ? { ...entry, label: input.name, description: input.description, permissions: [...input.permissions] }
            : entry,
        );
        return Promise.resolve({ ok: true });
      },
      deleteRole: (roleId) => {
        roles = roles.filter((entry) => entry.id !== roleId);
        return Promise.resolve({ ok: true });
      },
    },
  };
}
