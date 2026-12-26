/**
 * The overview frame's pure half: which place is open and the path to it,
 * the rows of its table with each figure summed over the units under a group row,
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

/**
 * What the frame shows: one network or group, or every top the caller may
 * see (a grant at two groups, or at units only, has no one place above it).
 */
export interface TenantOverviewPlace {
  /** The open network or group; absent when the frame shows every top. */
  readonly node?: TenantNetworkNode;
  /** What the figures and notices cover: the open place, or every top. */
  readonly scope: readonly TenantNetworkNode[];
  /** The table's rows: the open place's children, or every top. */
  readonly rows: readonly TenantNetworkNode[];
  /** From the top down to the open place, the open place last; empty at every top. */
  readonly path: readonly TenantNetworkNode[];
  /** Whether the frame is at the top (a network, the group a grant starts at, or every top). */
  readonly root: boolean;
  /** Whether a view of every top sits above the open place (the caller has several tops): the path's first step goes back to it. */
  readonly underEveryTop: boolean;
}

/** A network or group open; it is the root only as the one top (beside other tops it reads as a group). */
function opened(node: TenantNetworkNode, path: readonly TenantNetworkNode[], tops: number): TenantOverviewPlace {
  return { node, scope: [node], rows: node.children, path, root: path.length === 1 && tops === 1, underEveryTop: tops > 1 };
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
 * What the frame shows: the place asked for when it is a network or a group
 * in the tree; else the one top when it is a network or a group; else every
 * top, as the network screen's tree draws them. A unit is never the open
 * place (its panel is its own screen), but a unit at the top is a row.
 */
export function openPlace(places: readonly TenantNetworkTreePlace[], placeId?: string): TenantOverviewPlace | undefined {
  const tree = buildTree(places);
  const asked = placeId === undefined ? undefined : pathTo(tree, placeId);
  const askedNode = asked?.[asked.length - 1];
  if (asked && askedNode && askedNode.place.kind !== 'unit') return opened(askedNode, asked, tree.length);
  const [only] = tree;
  if (tree.length === 1 && only && only.place.kind !== 'unit') return opened(only, [only], 1);
  return tree.length === 0 ? undefined : { scope: tree, rows: tree, path: [], root: true, underEveryTop: false };
}

/** The ids of the units under some nodes, in the tree's order (a unit is under itself). */
export function unitsUnder(nodes: readonly TenantNetworkNode[]): string[] {
  return walk(nodes)
    .filter(({ node: each }) => each.place.kind === 'unit')
    .map(({ node: each }) => each.place.id);
}

/**
 * A figure summed over the units under some nodes, at any depth. A unit with
 * no value for it counts 0; `given` says whether any unit had one.
 */
export function sumUnder(
  nodes: readonly TenantNetworkNode[],
  values: TenantOverviewValues,
  key: string,
): { readonly total: number; readonly units: number; readonly given: boolean } {
  const ids = unitsUnder(nodes);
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

/**
 * Whether a row opens onto rows of its own: a network or a group, or a unit
 * with units under it (FUT-9154), at any depth.
 */
export function opensRow(node: TenantNetworkNode): boolean {
  return node.place.kind !== 'unit' || node.children.length > 0;
}

/**
 * A row's figure: a network or group sums every unit under it; a unit shows
 * its own number only, as its own screen does, since each unit under it has a
 * row of its own (FUT-9154).
 */
export function rowFigure(
  node: TenantNetworkNode,
  values: TenantOverviewValues,
  key: string,
): ReturnType<typeof sumUnder> {
  return sumUnder([node.place.kind === 'unit' ? { ...node, children: [] } : node], values, key);
}

/** The places that start open: the first row among the table's rows that opens. */
export function firstOpen(rows: readonly TenantNetworkNode[]): ReadonlySet<string> {
  const first = rows.find(opensRow);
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
 * The notices under some nodes, grouped by unit (each unit once). Units are in
 * the order of their most urgent notice, ties in the tree's order; inside a
 * unit the same order holds, ties in the order given.
 */
export function noticeGroups(
  nodes: readonly TenantNetworkNode[],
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
  const groups = unitsUnder(nodes).flatMap((id) => {
    const list = byUnit.get(id);
    const unit = findNode(nodes, id)?.place;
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
