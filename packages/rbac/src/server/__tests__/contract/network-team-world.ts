/**
 * The world of the FUT-8305 network team contract: the tree, its people, the
 * package's routes over ONE database (./state-chain-db), and the calls.
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }.
 * People: `own` owns the network (DIRECTOR at org:R); `gm` manages G
 * (HEAD_LIBRARIAN at org:G); `sm` manages S1 (HEAD_LIBRARIAN linked at S1).
 */
import type { RbacRequest, RbacResponse, RbacServerConfig } from '../../context';
import type { RbacNetworkInvite, RbacNetworkPlace } from '../../network-team-port';
import * as ptBR from '../../pt-BR';
import { assignRole, enrolMember, seedRole } from '../fake-db';
import { createTestHost, memberActor, type TestHost } from '../server-fixtures';

import { scopeParent, stateChainDb, type StateChain } from './state-chain-db';

const COPY = ptBR as Record<string, unknown>;
const NETWORK = COPY.PT_BR_RBAC_NETWORK_MESSAGES as Record<string, unknown>;
export const say = (key: string, arg?: string): string => {
  const value = NETWORK[key];
  return typeof value === 'function' ? (value as (a?: string) => string)(arg) : (value as string);
};

const TREE: RbacNetworkPlace[] = [
  { id: 'R', name: 'Rede', parentId: null, kind: 'network' },
  { id: 'G', name: 'Grupo Sul', parentId: 'R', kind: 'group' },
  { id: 'S1', name: 'Loja 1', parentId: 'G', kind: 'store' },
  { id: 'S2', name: 'Loja 2', parentId: 'G', kind: 'store' },
  { id: 'S3', name: 'Loja 3', parentId: 'R', kind: 'store' },
];

export type Level = 'every_store' | 'management' | 'one_store';

export interface World {
  h: TestHost;
  /** The places the host's port answers, each the very object it hands the package. */
  places: readonly RbacNetworkPlace[];
  chain: StateChain;
  orgGrant(userId: string, roleName: string, place: string): void;
  role(clientId: string, name: string, level: Level, permissions: string[]): void;
  holds(userId: string, scope: string, permission?: string): Promise<boolean>;
}

/** What a world adds to the tree: more stores straight under R (S4, S5, …), and pending invites. */
interface WorldOptions {
  moreStores?: number;
  invites?: readonly RbacNetworkInvite[];
  /** Told of each read of the invites: the host's own statement. */
  onInvites?: () => void;
}

/** The standalone store of the contract's tree: a tenant in no network. */
export const NO_NETWORK = 'Z';

/**
 * The world; `config` adds to the host's config (a bulk audit sink, say), and
 * `options` to its tree.
 */
export async function world(config: Partial<RbacServerConfig<never>> = {}, options: WorldOptions = {}): Promise<World> {
  let chain: StateChain | null = null;
  const more: RbacNetworkPlace[] = Array.from({ length: options.moreStores ?? 0 }, (_, index) => ({
    id: `S${index + 4}`,
    name: `Loja ${index + 4}`,
    parentId: 'R',
    kind: 'store',
  }));
  const tree = [...TREE, ...more];
  const extra = new Set(more.map((place) => place.id));
  const invites = options.invites;
  const h = createTestHost({
    scopeParent: (scope: string) => (extra.has(scope) ? 'org:R' : scopeParent(scope)),
    warmScope: () => Promise.resolve(),
    levels: { db: () => Promise.resolve(chain!.db), messages: COPY.PT_BR_RBAC_LEVEL_MESSAGES },
    network: {
      places: (tenantId: string) => Promise.resolve(tenantId === NO_NETWORK ? [] : tree),
      messages: NETWORK,
      ...(invites
        ? {
            invites: () => {
              options.onInvites?.();
              return Promise.resolve(invites);
            },
          }
        : {}),
    },
    ...config,
  } as never);
  chain = stateChainDb(h.state, h.db, (userId) => h.directory.has(userId));
  const bound = chain;
  await h.api.seedTenantRoles('R');
  const role = (clientId: string, name: string, level: Level, permissions: string[]): void => {
    bound.levels.set(seedRole(h.state, { clientId, name, permissions }), level);
  };
  role('R', 'Sommelier', 'every_store', ['titles:write']);
  role('R', 'Gerente regional', 'management', ['titles:write']);
  role('R', 'Turnos', 'every_store', ['shift:end:any']);
  role('S1', 'Caixa da casa', 'one_store', ['titles:write']);
  const orgGrant = (userId: string, roleName: string, place: string): void => {
    assignRole(h.state, userId, roleName, `org:${place}`);
    bound.owners.set(`${userId}|${roleName}|org:${place}`, 'R');
  };
  orgGrant('own', 'DIRECTOR', 'R');
  orgGrant('gm', 'HEAD_LIBRARIAN', 'G');
  const head = h.state.roles.find((r) => r.clientId === 'R' && r.name === 'HEAD_LIBRARIAN')!;
  const sm = enrolMember(h.state, 'S1', 'sm', 'HEAD_LIBRARIAN');
  h.state.membershipRoles.push({ id: `mr-sm`, membershipId: sm, roleId: head.id });
  for (const [id, name] of [
    ['own', 'Olga Dona'],
    ['gm', 'Gil Grupo'],
    ['sm', 'Sara Loja'],
    ['ana', 'Ana Souza'],
    ['bia', 'Bia Lima'],
  ]) {
    h.directory.set(id!, { id: id!, email: `${id}@rede.test`, name: name!, image: null });
  }
  const holds = async (userId: string, scope: string, permission = 'titles:write') =>
    (await h.api.guards.getActorPermissions(memberActor('S1', userId), scope)).has(permission as never);
  return { h, places: tree, chain, orgGrant, holds, role };
}

export function call(h: TestHost, method: string, path: string, request: Partial<RbacRequest> & { actor: RbacRequest['actor'] }): Promise<RbacResponse> {
  const found = h.api.routes.find((r) => r.method === method && r.path === path);
  if (!found) throw new Error(`No route ${method} ${path}`);
  return found.handle({ params: {}, query: {}, ...request });
}

type Access = { place: string; role: string };
type SavePeople = { userId: string; grant?: Access[]; revoke?: Access[] }[];
export const save = (h: TestHost, by: string | RbacRequest['actor'], people: SavePeople, validateOnly?: boolean) =>
  call(h, 'POST', '/network-team/accesses', {
    actor: typeof by === 'string' ? memberActor('S1', by) : by,
    body: { ...(validateOnly === undefined ? {} : { validateOnly }), people },
  });
export const problemsOf = (response: RbacResponse) => (response.body as { problems: { path: string; message: string }[] }).problems;
export const dataOf = <T,>(response: RbacResponse): T => (response.body as { data: T }).data;
