/**
 * The overview frame's pure half: which place is open and the path to it,
 * the rows of its table with each figure summed over the units under a row,
 * and the notices grouped by unit in order of urgency. No React here, so each
 * rule is tested on its own. The tree is the network screen's (`buildTree`),
 * never a second one.
 */
import type { TenantNetworkTreePlace } from '../client-types';
import { buildTree, findNode, walk, type TenantNetworkNode } from '../screen/model';

/** The numbers a unit has, by figure key, as the host gives them. */
export type TenantOverviewValues = Readonly<Record<string, Readonly<Record<string, number>>>>;

/** One notice on a unit: its kind ranks it, its words are the host's. */
export interface TenantOverviewNotice {
  readonly id: string;
  /** The unit it is about. A notice on any other place is not shown. */
  readonly placeId: string;
  /** Ranked by the config's `urgency`; a kind not listed there comes last. */
  readonly kind: string;
  readonly title: string;
  readonly detail?: string;
}

/** The open place, the path down to it, and the tree it sits in. */
export interface TenantOverviewPlace {
  readonly node: TenantNetworkNode;
  /** From the top down to the open place, the open place last. */
  readonly path: readonly TenantNetworkNode[];
  /** Whether the open place is a top (a network, or the group a grant starts at). */
  readonly root: boolean;
}

/** The path from a top down to a node, or `undefined` when it is not in the tree. */
function pathTo(nodes: readonly TenantNetworkNode[], id: string): TenantNetworkNode[] | undefined {
  for (const node of nodes) {
    if (node.place.id === id) return [node];
    const below = pathTo(node.children, id);
    if (below) return [node, ...below];
  }
  return undefined;
}

/**
 * The place the frame shows: the one asked for when it is a network or a
 * group in the tree, else the first top. A unit is never the open place (its
 * panel is its own screen).
 */
export function openPlace(places: readonly TenantNetworkTreePlace[], placeId?: string): TenantOverviewPlace | undefined {
  const tree = buildTree(places);
  const asked = placeId === undefined ? undefined : pathTo(tree, placeId);
  const askedNode = asked?.[asked.length - 1];
  if (asked && askedNode && askedNode.place.kind !== 'unit') {
    return { node: askedNode, path: asked, root: asked.length === 1 };
  }
  const top = tree.find((node) => node.place.kind !== 'unit');
  return top ? { node: top, path: [top], root: true } : undefined;
}

/** The ids of the units under a node, in the tree's order (a unit is under itself). */
export function unitsUnder(node: TenantNetworkNode): string[] {
  return walk([node])
    .filter(({ node: each }) => each.place.kind === 'unit')
    .map(({ node: each }) => each.place.id);
}

/**
 * A figure summed over the units under a node, at any depth. A unit with no
 * value for it counts 0; `given` says whether any unit had one.
 */
export function sumUnder(
  node: TenantNetworkNode,
  values: TenantOverviewValues,
  key: string,
): { readonly total: number; readonly units: number; readonly given: boolean } {
  const ids = unitsUnder(node);
  let total = 0;
  let given = false;
  for (const id of ids) {
    const value = values[id]?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value;
      given = true;
    }
  }
  return { total, units: ids.length, given };
}

/** The groups that start open: the first group directly under the open place. */
export function firstOpen(node: TenantNetworkNode): ReadonlySet<string> {
  const first = node.children.find((child) => child.place.kind === 'group');
  return new Set(first ? [first.place.id] : []);
}

/** One unit's notices, the most urgent first. */
export interface TenantOverviewNoticeGroup {
  readonly unit: TenantNetworkTreePlace;
  readonly notices: readonly TenantOverviewNotice[];
}

/** From this many units with notices, only the first few show until "more" is pressed. */
const MORE_FROM = 7;
/** How many units show before "more" is pressed. */
const SHOWN_BEFORE_MORE = 5;

/**
 * The notices under a node, grouped by unit (each unit once). Units are in
 * the order of their most urgent notice, ties in the tree's order; inside a
 * unit the same order holds, ties in the order given.
 */
export function noticeGroups(
  node: TenantNetworkNode,
  notices: readonly TenantOverviewNotice[],
  urgency: readonly string[],
): TenantOverviewNoticeGroup[] {
  const rank = (kind: string): number => {
    const at = urgency.indexOf(kind);
    return at === -1 ? urgency.length : at;
  };
  const byUnit = new Map<string, TenantOverviewNotice[]>();
  for (const notice of notices) {
    const list = byUnit.get(notice.placeId) ?? [];
    list.push(notice);
    byUnit.set(notice.placeId, list);
  }
  const groups = unitsUnder(node).flatMap((id) => {
    const list = byUnit.get(id);
    const unit = findNode([node], id)?.place;
    if (!list || !unit) return [];
    const sorted = list
      .map((notice, index) => ({ notice, index }))
      .sort((a, b) => rank(a.notice.kind) - rank(b.notice.kind) || a.index - b.index)
      .map(({ notice }) => notice);
    return [{ unit, notices: sorted }];
  });
  const top = (group: TenantOverviewNoticeGroup): number => rank(group.notices[0]?.kind ?? '');
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => top(a.group) - top(b.group) || a.index - b.index)
    .map(({ group }) => group);
}

/** The groups that show, and how many more "more" reveals (0: no "more"). */
export function shownGroups<T>(groups: readonly T[], expanded: boolean): { readonly shown: readonly T[]; readonly more: number } {
  if (expanded || groups.length < MORE_FROM) return { shown: groups, more: 0 };
  return { shown: groups.slice(0, SHOWN_BEFORE_MORE), more: groups.length - SHOWN_BEFORE_MORE };
}
