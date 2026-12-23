/**
 * The switcher's pure half: the places it can go to, the search over them,
 * the recent ones, the "few places" rule and when there is nothing to switch
 * between. It draws from the same tree the network screen builds.
 */
import { walk, type TenantNetworkNode } from './model';

/** A place the person reaches outside any network of theirs (the host knows them). */
export interface TenantSwitcherPlace {
  readonly id: string;
  readonly name: string;
}

/** What the person chose: the host navigates (and keeps the section between units). */
export interface TenantSwitcherChoice {
  readonly id: string;
  readonly name: string;
  readonly kind: 'network' | 'group' | 'unit';
  /** True for a place outside any network (handed in as `outside`). */
  readonly outside: boolean;
}

/** One place the switcher can show, with its path under its network. */
export interface SwitcherEntry {
  readonly choice: TenantSwitcherChoice;
  /** The names between the network and the place, the network and the place left out. */
  readonly path: readonly string[];
}

/** How many recent places the switcher keeps and shows. */
export const RECENT_MAX = 3;

/**
 * The recent list after the person opened `id`: it first, the rest after it
 * in their order, no repeat, at most `max`. The host keeps the list.
 */
export function rememberPlace(recent: readonly string[], id: string, max = RECENT_MAX): string[] {
  return [id, ...recent.filter((each) => each !== id)].slice(0, Math.max(1, max));
}

/** Every place of the tree and every outside place, in the tree's order, outside ones last. */
export function switcherEntries(
  tree: readonly TenantNetworkNode[],
  outside: readonly TenantSwitcherPlace[],
): SwitcherEntry[] {
  const entries: SwitcherEntry[] = [];
  const visit = (node: TenantNetworkNode, above: readonly string[]): void => {
    const { place } = node;
    entries.push({ choice: { id: place.id, name: place.name, kind: place.kind, outside: false }, path: above });
    const below = place.kind === 'network' ? above : [...above, place.name];
    for (const child of node.children) visit(child, below);
  };
  for (const top of tree) visit(top, []);
  const known = new Set(entries.map((entry) => entry.choice.id));
  for (const place of outside) {
    if (known.has(place.id)) continue;
    known.add(place.id);
    entries.push({ choice: { id: place.id, name: place.name, kind: 'unit', outside: true }, path: [] });
  }
  return entries;
}

/** Lower case, without accents, spaces collapsed: what a search compares. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim();
}

/**
 * The search: every group and unit at any depth, and every outside place,
 * whose name holds the typed text, accents and case aside. Networks are the
 * tree's top rows, always in sight, so they are not hits. Empty text: none.
 */
export function searchEntries(entries: readonly SwitcherEntry[], typed: string): SwitcherEntry[] {
  const query = foldText(typed);
  if (query === '') return [];
  return entries.filter((entry) => entry.choice.kind !== 'network' && foldText(entry.choice.name).includes(query));
}

/** The recent places the person can still reach, newest first, at most `RECENT_MAX`; unknown ids dropped. */
export function recentEntries(entries: readonly SwitcherEntry[], recent: readonly string[]): SwitcherEntry[] {
  const byId = new Map(entries.map((entry) => [entry.choice.id, entry]));
  const seen = new Set<string>();
  const found: SwitcherEntry[] = [];
  for (const id of recent) {
    const entry = byId.get(id);
    if (!entry || seen.has(id)) continue;
    seen.add(id);
    found.push(entry);
    if (found.length === RECENT_MAX) break;
  }
  return found;
}

/** How many units the networks hold, in total. */
function unitsIn(tree: readonly TenantNetworkNode[]): number {
  return tree.reduce((sum, top) => sum + top.units, 0);
}

/** A network this small shows its tree open and no recent section (the search stays). */
export const FEW_UNITS = 3;

export function isFew(tree: readonly TenantNetworkNode[]): boolean {
  return walk(tree).length > 0 && unitsIn(tree) <= FEW_UNITS;
}

/**
 * Nothing to switch between: no network place and at most one place outside.
 * The host's top bar then shows what it showed before the switcher.
 */
export function nothingToSwitch(tree: readonly TenantNetworkNode[], outside: readonly TenantSwitcherPlace[]): boolean {
  return walk(tree).length === 0 && new Set(outside.map((place) => place.id)).size <= 1;
}
