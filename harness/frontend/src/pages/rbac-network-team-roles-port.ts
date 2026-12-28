import {
  createRbacLabels,
  type MemoryNetworkTeamPort,
  type NetworkRole,
  type NetworkRoleHolder,
  type NetworkRoleInput,
  type NetworkRoleRecord,
  type NetworkRolesPort,
  type NetworkRolesViewer,
  type NetworkRoleWriteResult,
  type NetworkTeamPort,
} from '@12-apps/rbac/react';

/**
 * The harness's stand-in for the role endpoints (FUT-8301, FUT-8303), which do
 * not exist yet: the roles of the demo network, who holds each (read from the
 * team port, so the two tabs tell one story), and the refusals the server will
 * make. The catalog below is this host's, not the package's.
 */

const PERMISSIONS = [
  'orders:read',
  'orders:create',
  'orders:cancel',
  'tables:manage',
  'cash:open',
  'cash:audit',
  'products:read',
  'products:update',
  'delivery:update',
  'reports:read',
  'team:read',
  'team:invite',
  'roles:manage',
  'billing:manage',
] as const;

export const DEMO_PERMISSIONS = {
  list: PERMISSIONS,
  kind: (permission: string): 'class' | 'instance' => (permission === 'orders:cancel' ? 'instance' : 'class'),
};

export const DEMO_GOVERNANCE = {
  ownerPermissions: ['billing:manage'],
  sodPairs: [['cash:open', 'cash:audit']] as const,
};

export const DEMO_LABELS = createRbacLabels({
  domains: {
    orders: 'Pedidos',
    tables: 'Mesas',
    cash: 'Caixa',
    products: 'Produtos',
    delivery: 'Entregas',
    reports: 'Relatórios',
    team: 'Equipe',
    roles: 'Papéis',
    billing: 'Cobrança',
  },
  permissions: {
    'orders:read': 'Ver pedidos',
    'orders:create': 'Lançar pedidos',
    'orders:cancel': 'Cancelar pedidos',
    'tables:manage': 'Gerenciar mesas',
    'cash:open': 'Abrir o caixa',
    'cash:audit': 'Conferir o caixa',
    'products:read': 'Ver produtos',
    'products:update': 'Editar produtos',
    'delivery:update': 'Atualizar entregas',
    'reports:read': 'Ver relatórios',
    'team:read': 'Ver a equipe',
    'team:invite': 'Convidar pessoas',
    'roles:manage': 'Gerenciar papéis',
    'billing:manage': 'Gerenciar a cobrança',
  },
});

type Definition = Omit<NetworkRoleRecord, 'holders'>;

const ready = (name: string, label: string, level: Definition['level'], permissions: string[]): Definition => ({
  id: name,
  name,
  label,
  description: null,
  system: true,
  owner: false,
  level,
  permissions,
});

const custom = (name: string, label: string, level: Definition['level'], permissions: string[]): Definition => ({
  ...ready(name, label, level, permissions),
  system: false,
});

function demoDefinitions(): Definition[] {
  return [
    { ...ready('owner', 'Proprietário', 'management', []), owner: true, permissions: '*' },
    ready('admin', 'Administrador', 'management', PERMISSIONS.filter((id) => id !== 'billing:manage')),
    ready('finance', 'Financeiro', 'management', ['orders:read', 'reports:read', 'cash:audit']),
    custom('regional', 'Gerente regional', 'management', ['orders:read', 'reports:read', 'team:read']),
    ready('manager', 'Gerente', 'stores', ['orders:read', 'orders:create', 'orders:cancel', 'tables:manage', 'team:read']),
    ready('cashier', 'Caixa', 'stores', ['orders:read', 'cash:open']),
    ready('waiter', 'Garçom', 'stores', ['orders:read', 'orders:create', 'tables:manage']),
    { ...ready('courier', 'Entregador', 'stores', ['orders:read', 'delivery:update']), onlyAtStore: true },
    custom('trainee', 'Aprendiz', 'stores', ['orders:read']),
    { ...custom('sommelier', 'Sommelier', 'store', ['orders:read', 'products:read']), storeId: 'savassi' },
  ];
}

/** Whether two roles can be offered at one same place (R-P4). */
function meet(a: { level: string; storeId?: string }, b: { level: string; storeId?: string }): boolean {
  if (a.level === 'store' && b.level === 'store') return a.storeId === b.storeId;
  return !(a.level === 'management' && b.level === 'store') && !(a.level === 'store' && b.level === 'management');
}

export interface DemoRoles {
  port: NetworkRolesPort;
  /** The team port, offering the roles as they are now. */
  team: NetworkTeamPort;
  refuseNext: (message: string) => void;
  failNext: () => void;
  loseNextAnswer: () => void;
}

/** Who holds the role, read from the team port: people and pending invites. */
function holdersOf(memory: MemoryNetworkTeamPort, name: string): NetworkRoleHolder[] {
  const { people, invites } = memory.current();
  const has = (roles: readonly string[]): boolean => roles.includes(name);
  return [
    ...people.flatMap((person) =>
      person.accesses
        .filter((access) => has(access.roles))
        .map((access) => ({ key: person.userId, label: person.name, placeId: access.placeId, invite: false })),
    ),
    ...invites.flatMap((invited) =>
      invited.accesses
        .filter((access) => has(access.roles))
        .map((access) => ({ key: invited.id, label: invited.email, placeId: access.placeId, invite: true })),
    ),
  ];
}

/** The team port, offering the roles as they are now. */
function teamOver(memory: MemoryNetworkTeamPort, definitions: () => Definition[]): NetworkTeamPort {
  return {
    ...memory,
    load: async () => {
      const snapshot = await memory.load();
      const roles: NetworkRole[] = definitions().map(({ name, label, level, storeId, onlyAtStore }) => ({
        name,
        label,
        level,
        storeId,
        onlyAtStore,
      }));
      const grantableRoles = [
        ...snapshot.viewer.grantableRoles,
        ...roles.filter((role) => !snapshot.roles.some((known) => known.name === role.name)).map((role) => role.name),
      ];
      return { ...snapshot, roles, viewer: { ...snapshot.viewer, grantableRoles } };
    },
  };
}

const BH_PERMISSIONS = PERMISSIONS.filter((id) => id !== 'reports:read' && id !== 'billing:manage');

export function createDemoRoles(memory: MemoryNetworkTeamPort, managesOnlyBh: boolean): DemoRoles {
  let definitions = demoDefinitions();
  let pending: { kind: 'refuse'; message: string } | { kind: 'fail' } | { kind: 'lose' } | null = null;
  let serial = 0;
  const viewer: NetworkRolesViewer = managesOnlyBh
    ? { managePlaceIds: ['bh'], permissions: BH_PERMISSIONS }
    : { managePlaceIds: ['net'], permissions: '*' };

  const write = async (apply: () => NetworkRoleWriteResult): Promise<NetworkRoleWriteResult> => {
    const next = pending;
    pending = null;
    if (next?.kind === 'fail') throw new Error('network');
    if (next?.kind === 'refuse') return { ok: false, message: next.message };
    const result = apply();
    if (next?.kind === 'lose') throw new Error('network');
    return result;
  };

  const taken = (input: NetworkRoleInput, roleId: string | null): boolean =>
    definitions.some(
      (role) => role.id !== roleId && role.label.toLowerCase() === input.name.toLowerCase() && meet(role, input),
    );
  const nameTaken: NetworkRoleWriteResult = { ok: false, field: 'name', message: 'Já existe um papel com esse nome.' };

  const port: NetworkRolesPort = {
    load: () =>
      Promise.resolve({
        places: memory.current().places,
        roles: definitions.map((role) => ({ ...role, holders: holdersOf(memory, role.name) })),
        viewer,
      }),
    createRole: (input) =>
      write(() => {
        if (taken(input, null)) return nameTaken;
        serial += 1;
        const role = custom(`role-${serial}`, input.name, input.level, [...input.permissions]);
        definitions = [...definitions, { ...role, description: input.description, storeId: input.storeId }];
        return { ok: true };
      }),
    saveRole: (roleId, input) =>
      write(() => {
        if (taken(input, roleId)) return nameTaken;
        definitions = definitions.map((role) =>
          role.id === roleId
            ? {
                ...role,
                label: input.name,
                description: input.description,
                permissions: [...input.permissions],
                level: input.level,
                storeId: input.storeId,
              }
            : role,
        );
        return { ok: true };
      }),
    deleteRole: (roleId) =>
      write(() => {
        definitions = definitions.filter((role) => role.id !== roleId);
        return { ok: true };
      }),
  };

  return {
    port,
    team: teamOver(memory, () => definitions),
    refuseNext: (message) => {
      pending = { kind: 'refuse', message };
    },
    failNext: () => {
      pending = { kind: 'fail' };
    },
    loseNextAnswer: () => {
      pending = { kind: 'lose' };
    },
  };
}
