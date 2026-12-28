/**
 * The network screen's pure half: the tree it draws from the flat list the
 * server serves, the counts it shows, the places "where it sits" may offer,
 * and where each refusal is drawn. No React here, so each rule is tested on
 * its own.
 */
import type {
  TenantNetworkProblem,
  TenantNetworkTreePlace,
} from '../client-types';

/** A place with the places directly under it, in the server's order. */
export interface TenantNetworkNode {
  readonly place: TenantNetworkTreePlace;
  readonly children: readonly TenantNetworkNode[];
  /** How many units sit anywhere under it (a unit counts itself). */
  readonly units: number;
  /** How many groups sit anywhere under it. */
  readonly groups: number;
}

/**
 * Whether a row opens onto rows of its own: a network or a group, or a unit
 * with units under it (FUT-9154), at any depth. The overview's rule.
 */
export function opensRow(node: TenantNetworkNode): boolean {
  return node.place.kind !== 'unit' || node.children.length > 0;
}

/**
 * Whether a row folds in the switcher's tree (FUT-9270): it holds rows,
 * whatever its kind, and it is not the network, which always stays open.
 * Narrower than `opensRow`, which also opens an empty group: in the switcher
 * an empty group has nothing to fold.
 */
export function foldsRow(node: TenantNetworkNode): boolean {
  return node.place.kind !== 'network' && node.children.length > 0;
}

/**
 * The tree. A place whose parent is not in the list (a network, or a place
 * the server's cap cut its parent from) is a top row of its own.
 */
export function buildTree(places: readonly TenantNetworkTreePlace[]): TenantNetworkNode[] {
  const ids = new Set(places.map((place) => place.id));
  const childrenOf = new Map<string, TenantNetworkTreePlace[]>();
  const tops: TenantNetworkTreePlace[] = [];
  for (const place of places) {
    if (place.parentId === null || !ids.has(place.parentId)) {
      tops.push(place);
      continue;
    }
    const siblings = childrenOf.get(place.parentId) ?? [];
    siblings.push(place);
    childrenOf.set(place.parentId, siblings);
  }
  const seen = new Set<string>();
  const grow = (place: TenantNetworkTreePlace): TenantNetworkNode => {
    seen.add(place.id);
    const children = (childrenOf.get(place.id) ?? [])
      .filter((child) => !seen.has(child.id))
      .map(grow);
    const units = (place.kind === 'unit' ? 1 : 0) + children.reduce((sum, child) => sum + child.units, 0);
    const groups = children.reduce((sum, child) => sum + child.groups + (child.place.kind === 'group' ? 1 : 0), 0);
    return { place, children, units, groups };
  };
  return tops.map(grow);
}

/** Every node, depth first, each with its depth. */
export function walk(nodes: readonly TenantNetworkNode[], depth = 0): { node: TenantNetworkNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...walk(node.children, depth + 1)]);
}

/** The node of an id, anywhere in the tree. */
export function findNode(nodes: readonly TenantNetworkNode[], id: string): TenantNetworkNode | undefined {
  for (const node of nodes) {
    if (node.place.id === id) return node;
    const below = findNode(node.children, id);
    if (below) return below;
  }
  return undefined;
}

/** The ids of a node and everything under it. */
function subtreeIds(node: TenantNetworkNode): Set<string> {
  return new Set(walk([node]).map(({ node: each }) => each.place.id));
}

/**
 * The top a place belongs to: its network, or, for a caller whose grant is on
 * a group, that group (the read answers only what is at or below a grant, so
 * the group is a top row whose parent is not in the list). Every move and
 * every new group stays inside it; the server still refuses one that leaves
 * the network.
 */
export function networkOf(nodes: readonly TenantNetworkNode[], id: string): TenantNetworkNode | undefined {
  return nodes.find((top) => findNode([top], id) !== undefined);
}

/** One choice of "where it sits": the network itself or a group in it. */
export interface TenantNetworkParentChoice {
  readonly id: string;
  readonly kind: 'network' | 'group';
  readonly name: string;
  readonly depth: number;
}

/**
 * Where a place may sit: the network and its groups that the caller manages,
 * in ONE network (a place never leaves its own), never the place itself nor
 * anything under it. `movingId` is absent for a place still to be created.
 */
export function parentChoices(network: TenantNetworkNode, movingId?: string): TenantNetworkParentChoice[] {
  const moving = movingId === undefined ? undefined : findNode([network], movingId);
  const excluded = moving ? subtreeIds(moving) : new Set<string>();
  return walk([network])
    .filter(({ node }) => node.place.kind !== 'unit' && node.place.canManage && !excluded.has(node.place.id))
    .map(({ node, depth }) => ({
      id: node.place.id,
      kind: node.place.kind === 'network' ? 'network' : 'group',
      name: node.place.name,
      depth,
    }));
}

/**
 * Where a group may move: the choices in its top, with its current parent
 * first when the caller may not choose it (it is still where the group sits,
 * so the field never reads as empty). `undefined` when the group IS a top (a
 * grant's own group, or one whose parent was cut): its parent is not in the
 * tree, so there is no move to offer, only the name and the delete.
 */
export function moveChoices(top: TenantNetworkNode, id: string): TenantNetworkParentChoice[] | undefined {
  const parentId = findNode([top], id)?.place.parentId;
  const current = parentId ? findNode([top], parentId) : undefined;
  if (!current) return undefined;
  const choices = parentChoices(top, id);
  if (choices.some((choice) => choice.id === current.place.id)) return choices;
  const kind = current.place.kind === 'network' ? 'network' : 'group';
  return [{ id: current.place.id, kind, name: current.place.name, depth: 0 }, ...choices];
}

/**
 * The tops in which the caller may create a group (manages some place to hold
 * it): a network, or the group a grant starts at.
 */
export function networksToCreateIn(nodes: readonly TenantNetworkNode[]): TenantNetworkNode[] {
  return nodes.filter((top) => parentChoices(top).length > 0);
}

/** Where a refusal is drawn in a panel. */
type TenantNetworkProblemSpot = 'name' | 'parent' | 'panel';

/**
 * A problem's spot. `rows[0].name` and `rows[0].address` (a group's address
 * comes from its name) are the name's; `parentId` is "where it sits"'s. A
 * move refused because the new place already has that address or code is
 * drawn at "where it sits" too: the move is what failed, not the name.
 */
const TAKEN_CODES: ReadonlySet<string> = new Set(['address-taken', 'code-taken']);
const BAD_PARENT_CODES: ReadonlySet<string> = new Set(['cycle', 'not-a-group', 'other-network']);
const NAME_FIELDS: ReadonlySet<string> = new Set(['name', 'address']);

export function problemSpot(problem: TenantNetworkProblem, moved: boolean): TenantNetworkProblemSpot {
  const field = problem.path.replace(/^rows\[\d+\]\./, '');
  if (field === 'parentId') return 'parent';
  if (moved && TAKEN_CODES.has(problem.code)) return 'parent';
  if (NAME_FIELDS.has(field)) return 'name';
  return moved && BAD_PARENT_CODES.has(problem.code) ? 'parent' : 'panel';
}

/** Where a refusal is drawn in a unit panel. */
type TenantNetworkUnitSpot = 'name' | 'address' | 'contact' | 'code' | 'parent' | 'panel';

const UNIT_FIELDS: ReadonlyMap<string, TenantNetworkUnitSpot> = new Map([
  ['name', 'name'],
  ['address', 'address'],
  ['contactEmail', 'contact'],
  ['code', 'code'],
  ['parentId', 'parent'],
]);

/**
 * A unit problem's spot: each field's own. A move is what failed when the new
 * place already has the unit's address, or its code and the code was not
 * changed in the same save (E-J3): those are drawn at "where it sits", as is
 * a refused parent.
 */
export function unitProblemSpot(
  problem: TenantNetworkProblem,
  change: { readonly moved: boolean; readonly codeChanged: boolean },
): TenantNetworkUnitSpot {
  const field = problem.path.replace(/^rows\[\d+\]\./, '');
  if (change.moved) {
    if (problem.code === 'address-taken') return 'parent';
    if (problem.code === 'code-taken' && !change.codeChanged) return 'parent';
    if (BAD_PARENT_CODES.has(problem.code)) return 'parent';
  }
  return UNIT_FIELDS.get(field) ?? 'panel';
}

/** The places once a write was applied, with no re-read. */
export function applyCreate(
  places: readonly TenantNetworkTreePlace[],
  created: TenantNetworkTreePlace,
): TenantNetworkTreePlace[] {
  // Idempotent by id: the live echo of the caller's own create can land
  // before the write's answer, and the row is drawn once (FUT-9278).
  if (!places.some((place) => place.id === created.id)) return [...places, created];
  return places.map((place) => (place.id === created.id ? created : place));
}

export function applyPatch(
  places: readonly TenantNetworkTreePlace[],
  id: string,
  patch: { readonly name?: string; readonly code?: string | null; readonly parentId?: string },
): TenantNetworkTreePlace[] {
  return places.map((place) => (place.id === id ? { ...place, ...patch } : place));
}

export function applyDelete(
  places: readonly TenantNetworkTreePlace[],
  deleted: readonly string[],
): TenantNetworkTreePlace[] {
  const gone = new Set(deleted);
  // Anything whose chain reaches a deleted place goes with it, so a server
  // answer naming only the top still leaves no orphan row behind.
  const byId = new Map(places.map((place) => [place.id, place]));
  const isGone = (place: TenantNetworkTreePlace): boolean => {
    let cursor: TenantNetworkTreePlace | undefined = place;
    const visited = new Set<string>();
    while (cursor && !visited.has(cursor.id)) {
      if (gone.has(cursor.id)) return true;
      visited.add(cursor.id);
      cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId);
    }
    return false;
  };
  return places.filter((place) => !isGone(place));
}
