/**
 * The network's one tree model (FUT-9271): the tree every network screen
 * draws from (the network screen's tree, the switcher and the overview), and
 * the rules about it. A place's children, whether it holds rows, its subtree,
 * and the counts it shows are decided here only, from its children whatever
 * its kind, so a unit under a unit (FUT-8804) or the next kind of nesting is
 * one change here, never one per screen. No React here.
 */
import type { TenantNetworkTreePlace } from './client-types';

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

/** The path from a top down to a node, the node last, or `undefined` when it is not in the tree. */
export function pathTo(nodes: readonly TenantNetworkNode[], id: string): TenantNetworkNode[] | undefined {
  for (const node of nodes) {
    if (node.place.id === id) return [node];
    const below = pathTo(node.children, id);
    if (below) return [node, ...below];
  }
  return undefined;
}

/** How many units the tops hold, in total. */
export function unitsIn(tree: readonly TenantNetworkNode[]): number {
  return tree.reduce((sum, top) => sum + top.units, 0);
}

/** The ids of the units under some nodes, in the tree's order (a unit is under itself). */
export function unitsUnder(nodes: readonly TenantNetworkNode[]): string[] {
  return walk(nodes)
    .filter(({ node }) => node.place.kind === 'unit')
    .map(({ node }) => node.place.id);
}

/** Whether a place has places under it, whatever its kind. */
export function holdsRows(node: TenantNetworkNode): boolean {
  return node.children.length > 0;
}

/**
 * Whether a place is made to hold others (a network or a group), whatever it
 * holds now. A unit is not, even with units under it: it is opened on its own
 * screen, and its row reads as a unit.
 */
export function isContainer(node: TenantNetworkNode): boolean {
  return node.place.kind !== 'unit';
}

/**
 * The unit count a row names: a network's or a group's units at any depth;
 * none for a unit, whose row reads its own details (an address, a figure).
 */
export function rowUnitCount(node: TenantNetworkNode): number | undefined {
  return isContainer(node) ? node.units : undefined;
}

/**
 * The units a row's figures cover: every unit under a network or a group; a
 * unit only itself, since each unit under it has a row of its own (FUT-9154).
 */
export function rowUnits(node: TenantNetworkNode): string[] {
  return isContainer(node) ? unitsUnder([node]) : [node.place.id];
}

/**
 * Whether a row opens onto rows of its own: a network or a group, or a unit
 * with units under it (FUT-9154), at any depth. The overview's rule.
 */
export function opensRow(node: TenantNetworkNode): boolean {
  return isContainer(node) || holdsRows(node);
}

/**
 * Whether a row folds in the switcher's tree (FUT-9270): it holds rows,
 * whatever its kind, and it is not the network, which always stays open.
 * Narrower than `opensRow`, which also opens an empty group: in the switcher
 * an empty group has nothing to fold.
 */
export function foldsRow(node: TenantNetworkNode): boolean {
  return node.place.kind !== 'network' && holdsRows(node);
}
