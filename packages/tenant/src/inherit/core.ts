/**
 * Inheritance down the tenant tree, the pure half: no I/O.
 *
 * An ITEM has a SOURCE: the place (a tenant node) where it is defined. A value
 * set at a place holds at every place below it, field by field: at any place
 * the value of a field is the one set by the NEAREST place on its path, the
 * place itself first. A place that sets a field OVERRIDES it (for that field
 * only, every other field keeps following); dropping its value puts it back
 * to FOLLOWING.
 *
 * Switches are booleans set per place, an exception at any depth: at a place a
 * switch is the one set by the nearest place on its path, else the host's
 * default. A field may be GATED by a switch: a value set below the source
 * applies only where that switch is on at the place that set it. A field the
 * item LOCKS applies the source's value everywhere below it.
 *
 * Nothing is ever deleted to make a value stop applying: a value a switch, a
 * lock or the item's reach no longer lets apply is KEPT, reported as such, and
 * applies again the moment the switch, the lock or the reach comes back.
 */
import type { TenantTreeNode } from '../port';
import { assertSegment, parsePath } from '../tree/path';

/** Why an inheritance read or write was refused. */
export type TenantInheritanceErrorCode =
  /** An id, a field or a switch name is not a non-empty string. */
  | 'invalid-id'
  /** The field is not one the host configured. */
  | 'unknown-field'
  /** The switch is not one the host configured. */
  | 'unknown-switch'
  /** No item has the id. */
  | 'unknown-item'
  /** The place is not the item's source nor below it. */
  | 'outside'
  /** The item is not offered at the place. */
  | 'not-offered'
  /** The item locks the field: no place below the source may set it. */
  | 'locked'
  /** The field's switch is off at the place. */
  | 'forbidden'
  /** The host's read answered rows the request did not ask for. */
  | 'corrupt-read';

/** Thrown when an inheritance read or write is refused; `code` says why. */
export class TenantInheritanceError extends Error {
  readonly code: TenantInheritanceErrorCode;

  constructor(code: TenantInheritanceErrorCode, message: string) {
    super(`@12-apps/tenant: ${message}`);
    this.name = 'TenantInheritanceError';
    this.code = code;
  }
}

/** One field's value as set at one place (the source's own, or an override). */
export interface PlacedValue<V = unknown> {
  placeId: string;
  field: string;
  value: V;
}

/** One switch as set at one place (the general rule at a root, an exception below). */
export interface PlacedSwitch {
  placeId: string;
  switchId: string;
  on: boolean;
}

/** Where an item is defined and how far it reaches. */
export interface ItemSource {
  /** The place the item is defined at. */
  sourceId: string;
  /**
   * Where below the source the item is offered, as subtree roots: offering
   * it at a group offers it at every place below that group. null: every
   * place below the source (a new item reaches every place at once). The
   * source itself always holds the item.
   */
  offeredAt: readonly string[] | null;
  /** Fields the item locks: below the source, the source's value applies, whatever is set. */
  locked: readonly string[];
}

/** The host's configured vocabulary of fields and switches. */
export interface InheritanceRules {
  /** Every field an item may carry. */
  fields: readonly string[];
  /** Every switch, with the value that holds where no place on the path sets it. */
  switches: Readonly<Record<string, boolean>>;
  /** A gated field and the switch that must be on at a place for its own value to apply. */
  gates: Readonly<Record<string, string>>;
}

/** A switch at a place: its value and the place that decided it (null: the default). */
export interface ResolvedSwitch {
  on: boolean;
  from: string | null;
}

/** Why a place's own value is kept rather than applying. */
export type KeptReason = 'switch-off' | 'locked' | 'not-offered';

/** One field at one place. */
export interface ResolvedField<V = unknown> {
  /** The value that applies; undefined when no place on the path sets it. */
  value: V | undefined;
  /** The place whose value applies; null when none does. */
  from: string | null;
  /**
   * False when a value set at the place itself, below the source, applies
   * (an override); true otherwise. The source's own values define the item,
   * so the source always reads true.
   */
  following: boolean;
  /**
   * What the place would follow without a value of its own (the value set
   * by the nearest place above it that applies); undefined when none.
   */
  inherited: V | undefined;
  /** The place's own value when it is stored but does not apply. */
  kept?: { value: V; reason: KeptReason };
}

/** An item at one place. */
export interface ResolvedItem<V = unknown> {
  placeId: string;
  /** Whether the item is offered at the place. */
  offered: boolean;
  fields: Record<string, ResolvedField<V>>;
}

/** Equality of two JSON-shaped values (numbers, strings, booleans, null, arrays, plain objects). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/** Refuse a name that is not a non-empty string. */
export function assertName(kind: string, name: unknown): asserts name is string {
  if (typeof name !== 'string' || name.length === 0) {
    throw new TenantInheritanceError('invalid-id', `"${String(name)}" cannot be ${kind}`);
  }
}

/** The ids of a place's path, root first, refusing a node whose path does not end in its id. */
export function pathIds(node: TenantTreeNode): string[] {
  assertSegment(node.id);
  const ids = parsePath(node.path);
  if (ids[ids.length - 1] !== node.id) {
    throw new TenantInheritanceError('corrupt-read', `place "${node.id}" has the path "${node.path}"`);
  }
  return ids;
}

/**
 * Every configured switch at the place whose path is `ids` (root first): the
 * value set by the nearest place on the path, else the default.
 */
export function resolveSwitches(
  ids: readonly string[],
  switches: readonly PlacedSwitch[],
  defaults: Readonly<Record<string, boolean>>,
): Record<string, ResolvedSwitch> {
  const depth = new Map(ids.map((id, index) => [id, index]));
  const resolved: Record<string, ResolvedSwitch & { depth: number }> = {};
  for (const [switchId, on] of Object.entries(defaults)) resolved[switchId] = { on, from: null, depth: -1 };
  for (const placed of switches) {
    const at = depth.get(placed.placeId);
    const current = resolved[placed.switchId];
    if (at === undefined || current === undefined || at <= current.depth) continue;
    resolved[placed.switchId] = { on: placed.on, from: placed.placeId, depth: at };
  }
  return Object.fromEntries(
    Object.entries(resolved).map(([switchId, { on, from }]) => [switchId, { on, from }]),
  );
}

/** Everything one resolution reads: the item, its values and the switches on the path. */
export interface ResolveInput<V = unknown> {
  rules: InheritanceRules;
  source: ItemSource;
  /** The place, with its path. */
  place: TenantTreeNode;
  /** The item's values; values of places off the path are ignored. */
  values: readonly PlacedValue<V>[];
  /** The switches; switches of places off the path are ignored. */
  switches: readonly PlacedSwitch[];
  /**
   * Whether the item is offered at some place below this one (see
   * `placesAboveOffered`). Only read when it is not offered at the place
   * itself: a group's own value then still applies, since it reaches the
   * offered places below it. Absent: false.
   */
  offeredBelow?: boolean;
}

/**
 * Whether the item is offered at a place whose path is `ids`: the place is
 * the source, or `offeredAt` is null, or it names the place or a group on the
 * place's path below the source.
 */
export function isOffered(source: ItemSource, ids: readonly string[]): boolean {
  const at = ids.indexOf(source.sourceId);
  if (at < 0) return false;
  const { offeredAt } = source;
  if (at === ids.length - 1 || offeredAt === null) return true;
  return ids.slice(at + 1).some((id) => offeredAt.includes(id));
}

/**
 * The ids of the places among `nodes` that have a place the item is offered
 * at strictly below them: a value they set reaches those places. `nodes` is
 * the host's read of a subtree (every place below the ones asked about).
 */
export function placesAboveOffered(source: ItemSource, nodes: readonly TenantTreeNode[]): Set<string> {
  const above = new Set<string>();
  for (const node of nodes) {
    const ids = pathIds(node);
    if (!isOffered(source, ids)) continue;
    ids.slice(0, -1).forEach((id) => above.add(id));
  }
  return above;
}

/**
 * Why a value set at `ids[at]` does not apply, or null when it does. The
 * source's own values always apply; a value below it is held by the item's
 * lock, by its reach (judged at the place resolved: a group's value reaches
 * every offered place below it, listed or not) and by the field's switch at
 * the place that set it.
 */
function blockedBy<V>(scope: FieldScope<V>, at: number, field: string): KeptReason | null {
  const { input } = scope;
  if (at === scope.sourceAt) return null;
  if (input.source.locked.includes(field)) return 'locked';
  if (!scope.reached) return 'not-offered';
  const gate = input.rules.gates[field];
  if (gate !== undefined && scope.switchesAt(at)[gate]?.on !== true) return 'switch-off';
  return null;
}

/** What one field resolution works on: the place's path and its switches, memoized per depth. */
interface FieldScope<V> {
  input: ResolveInput<V>;
  ids: readonly string[];
  /** The depth of the place itself, the last id. */
  own: number;
  /** The depth of the item's source. */
  sourceAt: number;
  /** Whether values below the source reach the place: offered there, or at a place below it. */
  reached: boolean;
  switchesAt: (depth: number) => Record<string, ResolvedSwitch>;
}

interface PickedValues<V> {
  /** The nearest value that applies: the field's value. */
  applying?: PlacedValue<V>;
  /** The nearest value that applies above the place: what it follows. */
  inherited?: PlacedValue<V>;
  kept?: ResolvedField<V>['kept'];
}

/** Walk a field's values on the path, nearest first, setting aside the ones that do not apply. */
function pickValues<V>(
  scope: FieldScope<V>,
  field: string,
  set: readonly { placed: PlacedValue<V>; at: number }[],
): PickedValues<V> {
  const picked: PickedValues<V> = {};
  for (const { placed, at } of set) {
    const blocked = blockedBy(scope, at, field);
    if (blocked !== null) {
      if (at === scope.own) picked.kept = { value: placed.value, reason: blocked };
      continue;
    }
    picked.applying ??= placed;
    if (at < scope.own) {
      picked.inherited = placed;
      break;
    }
  }
  return picked;
}

/** One field at the place, from its values on the path at or below the source, nearest first. */
function resolveField<V>(
  scope: FieldScope<V>,
  field: string,
  set: readonly { placed: PlacedValue<V>; at: number }[],
): ResolvedField<V> {
  const { input, own } = scope;
  const { applying, inherited, kept } = pickValues(scope, field, set);
  const from = applying === undefined ? null : applying.placeId;
  const following = from !== input.place.id || scope.sourceAt === own;
  const resolved: ResolvedField<V> = { value: applying?.value, from, following, inherited: inherited?.value };
  if (kept !== undefined) resolved.kept = kept;
  return resolved;
}

/** The item's values on the path at or below the source, by field, nearest first. */
function valuesByField<V>(
  values: readonly PlacedValue<V>[],
  ids: readonly string[],
  sourceAt: number,
): Map<string, { placed: PlacedValue<V>; at: number }[]> {
  const depthOf = new Map(ids.map((id, index) => [id, index]));
  const byField = new Map<string, { placed: PlacedValue<V>; at: number }[]>();
  for (const placed of values) {
    const at = depthOf.get(placed.placeId) ?? -1;
    if (at < sourceAt) continue;
    const list = byField.get(placed.field) ?? [];
    list.push({ placed, at });
    byField.set(placed.field, list);
  }
  for (const list of byField.values()) list.sort((a, b) => b.at - a.at);
  return byField;
}

/** The item at one place: whether it is offered there, and each field's value and where it comes from. */
export function resolveItem<V = unknown>(input: ResolveInput<V>): ResolvedItem<V> {
  const ids = pathIds(input.place);
  const sourceAt = ids.indexOf(input.source.sourceId);
  if (sourceAt < 0) {
    throw new TenantInheritanceError(
      'outside',
      `place "${input.place.id}" is not "${input.source.sourceId}" nor below it`,
    );
  }
  const cache = new Map<number, Record<string, ResolvedSwitch>>();
  const switchesAt = (depth: number): Record<string, ResolvedSwitch> => {
    let found = cache.get(depth);
    if (found === undefined) {
      found = resolveSwitches(ids.slice(0, depth + 1), input.switches, input.rules.switches);
      cache.set(depth, found);
    }
    return found;
  };
  const offered = isOffered(input.source, ids);
  const reached = offered || input.offeredBelow === true;
  const scope: FieldScope<V> = { input, ids, own: ids.length - 1, sourceAt, reached, switchesAt };
  const byField = valuesByField(input.values, ids, sourceAt);
  const fields: Record<string, ResolvedField<V>> = {};
  for (const field of input.rules.fields) fields[field] = resolveField(scope, field, byField.get(field) ?? []);
  return { placeId: input.place.id, offered, fields };
}
