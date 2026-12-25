import {
  createStoreChainPort,
  PT_BR_STORE_CHAIN_COPY,
  RbacHttpError,
  type RbacTransport,
  type StoreChainOptions,
  type StoreChainSnapshot,
} from '@12-apps/rbac/react';

/**
 * The store screens of a store in a network (FUT-8314), bound the way a host
 * binds them (FUT-8315): the package's own `createStoreChainPort`, which reads
 * `GET /store-chain` and writes a store's own role through `/roles`. This
 * harness's backend has no network port, so the transport under it answers
 * those paths from memory; every other path is refused, which is how a moved
 * route shows up here. Off by default, so the page is the single store's;
 * `rede=1` in the hash's query turns it on. The roster under "Da loja" is
 * still the backend's: `chef-1` is in both.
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

/** The wire's level back to the screen's: the routes take `one_store`. */
const SCREEN_LEVEL: Record<string, Role['level']> = {
  every_store: 'stores',
  management: 'management',
  one_store: 'store',
};

interface RoleBody {
  name: string;
  description: string | null;
  permissions: string[];
  level: string;
}

/** `GET /store-chain` and the `/roles` writes, answered from memory. */
function memoryTransport(apiBase: string, inNetwork: boolean): RbacTransport {
  const roleOf = (path: string): string | null =>
    path.startsWith(`${apiBase}/roles/`) ? decodeURIComponent(path.slice(`${apiBase}/roles/`.length)) : null;
  return {
    get: <T>(path: string) =>
      path === `${apiBase}/store-chain`
        ? Promise.resolve({ data: inNetwork ? snapshot() : null } as unknown as T)
        : Promise.reject(new RbacHttpError(404, path)),
    send: <T>(path: string, method: string, body?: unknown) => {
      const input = body as RoleBody | undefined;
      const id = roleOf(path);
      if (method === 'POST' && path === `${apiBase}/roles` && input) {
        serial += 1;
        const created = role(`store-${serial}`, input.name, SCREEN_LEVEL[input.level] ?? 'store', [...input.permissions]);
        roles = [...roles, { ...created, system: false, description: input.description, storeId: 'harness' }];
      } else if (method === 'PATCH' && id && input) {
        roles = roles.map((entry) =>
          entry.id === id
            ? { ...entry, label: input.name, description: input.description, permissions: [...input.permissions] }
            : entry,
        );
      } else if (method === 'DELETE' && id) {
        roles = roles.filter((entry) => entry.id !== id);
      } else {
        return Promise.resolve({ ok: false as const, error: `${method} ${path} is not a store-chain route`, status: 404 });
      }
      return Promise.resolve({ ok: true as const, data: {} as unknown as T });
    },
  };
}

export function harnessStoreChain(apiBase: string, inNetwork: boolean): StoreChainOptions {
  return {
    copy: PT_BR_STORE_CHAIN_COPY,
    defaultPermissions: ['titles:read:all'],
    // The panel closes and the list reads again; this page has no toast to show.
    notify: () => undefined,
    port: createStoreChainPort(apiBase, memoryTransport(apiBase, inNetwork)),
  };
}
