/**
 * What a change would do, place by place, without writing anything: the
 * impact preview a host shows before it confirms, and the plan its
 * propagation applies after.
 *
 * Every place the item reaches is resolved before and after the change, and
 * the two are compared: a field that FOLLOWS moves to its new value; a field
 * the place OVERRIDES stays, and the place is due a notice carrying the
 * source's value before and after and its own; an own value that stops
 * applying is KEPT, one that applies again is RESTORED; the item may be
 * ADDED to or REMOVED from a place; a switch may flip.
 */
import type { TenantTreeNode } from '../port';
import {
  TenantInheritanceError,
  pathIds,
  resolveItem,
  resolveSwitches,
  sameValue,
  type InheritanceRules,
  type ItemSource,
  type PlacedSwitch,
  type PlacedValue,
  type ResolvedItem,
} from './core';

/** A proposed change. `undefined` for a value or a switch drops what the place set. */
export type InheritanceChange<V = unknown> =
  /** Set (or drop) a field's value at a place: the source's own edit, or an override below it. */
  | { kind: 'value'; placeId: string; field: string; value: V | undefined }
  /** Set (or drop) a switch at a place: the general rule at a root, an exception below. */
  | { kind: 'switch'; placeId: string; switchId: string; on: boolean | undefined }
  /** Where the item is offered below its source (null: every place). */
  | { kind: 'offered'; offeredAt: readonly string[] | null }
  /** Lock or unlock fields of the item. */
  | { kind: 'locked'; locked: readonly string[] };

/** What happens to one field at one place. */
export type FieldEffect<V = unknown> =
  /** The place follows the field: its value moves. */
  | { field: string; kind: 'moves'; before: V | undefined; after: V | undefined }
  /**
   * The place overrides the field and what it would follow changed: a notice
   * is due, with the source's value before and after and the place's own.
   */
  | { field: string; kind: 'notice'; sourceBefore: V | undefined; sourceAfter: V | undefined; own: V | undefined }
  /** The place's own value stops applying and is kept; the followed value applies. */
  | { field: string; kind: 'kept'; own: V; after: V | undefined }
  /** The place's kept value applies again. */
  | { field: string; kind: 'restored'; before: V | undefined; own: V };

/** What happens at one place. Only places where something happens are listed. */
export interface PlaceEffect<V = unknown> {
  placeId: string;
  /** The item starts or stops being offered there; null when that does not change. */
  offered: 'added' | 'removed' | null;
  /** Switches whose value at the place flips. */
  switches: Array<{ switchId: string; before: boolean; after: boolean }>;
  fields: Array<FieldEffect<V>>;
}

/** The preview: per-place effects and their counts. */
export interface InheritanceImpact<V = unknown> {
  places: Array<PlaceEffect<V>>;
  counts: {
    /** Places where anything happens. */
    places: number;
    added: number;
    removed: number;
    moves: number;
    notices: number;
    kept: number;
    restored: number;
    /** Places where at least one switch flips. */
    switched: number;
  };
}

/** The state a preview starts from: everything the item's resolution reads, over its whole reach. */
export interface InheritanceState<V = unknown> {
  rules: InheritanceRules;
  source: ItemSource;
  values: readonly PlacedValue<V>[];
  switches: readonly PlacedSwitch[];
}

/** The state after the change: a new array or source, never a mutation of the old. */
export function applyChange<V>(state: InheritanceState<V>, change: InheritanceChange<V>): InheritanceState<V> {
  switch (change.kind) {
    case 'value': {
      const values = state.values.filter(
        (placed) => !(placed.placeId === change.placeId && placed.field === change.field),
      );
      if (change.value !== undefined) values.push({ placeId: change.placeId, field: change.field, value: change.value });
      return { ...state, values };
    }
    case 'switch': {
      const switches = state.switches.filter(
        (placed) => !(placed.placeId === change.placeId && placed.switchId === change.switchId),
      );
      if (change.on !== undefined) switches.push({ placeId: change.placeId, switchId: change.switchId, on: change.on });
      return { ...state, switches };
    }
    case 'offered':
      return { ...state, source: { ...state.source, offeredAt: change.offeredAt } };
    case 'locked':
      return { ...state, source: { ...state.source, locked: change.locked } };
    default: {
      const unknown: never = change;
      throw new TenantInheritanceError('invalid-id', `unknown change ${JSON.stringify(unknown)}`);
    }
  }
}

function fieldEffect<V>(
  field: string,
  before: ResolvedItem<V>,
  after: ResolvedItem<V>,
  placeId: string,
): FieldEffect<V> | null {
  const was = before.fields[field];
  const now = after.fields[field];
  if (was === undefined || now === undefined) return null;
  const ownBefore = was.from === placeId && !was.following;
  const ownAfter = now.from === placeId && !now.following;
  if (ownBefore && !ownAfter && now.kept !== undefined) {
    return { field, kind: 'kept', own: now.kept.value, after: now.value };
  }
  if (!ownBefore && ownAfter && was.kept !== undefined) {
    return { field, kind: 'restored', before: was.value, own: now.value as V };
  }
  if (ownBefore && ownAfter) {
    if (sameValue(was.inherited, now.inherited) || sameValue(now.value, now.inherited)) return null;
    return { field, kind: 'notice', sourceBefore: was.inherited, sourceAfter: now.inherited, own: now.value };
  }
  if (sameValue(was.value, now.value)) return null;
  return { field, kind: 'moves', before: was.value, after: now.value };
}

function placeEffect<V>(
  node: TenantTreeNode,
  before: InheritanceState<V>,
  after: InheritanceState<V>,
): PlaceEffect<V> | null {
  const ids = pathIds(node);
  const wasItem = resolveItem({ ...before, place: node });
  const nowItem = resolveItem({ ...after, place: node });
  const offered = wasItem.offered === nowItem.offered ? null : nowItem.offered ? 'added' : 'removed';
  const wasSwitches = resolveSwitches(ids, before.switches, before.rules.switches);
  const nowSwitches = resolveSwitches(ids, after.switches, after.rules.switches);
  const switches = Object.keys(before.rules.switches)
    .filter((switchId) => wasSwitches[switchId]?.on !== nowSwitches[switchId]?.on)
    .map((switchId) => ({
      switchId,
      before: wasSwitches[switchId]?.on === true,
      after: nowSwitches[switchId]?.on === true,
    }));
  // A place the item is not offered at, before and after, has no fields to tell.
  const fields =
    wasItem.offered || nowItem.offered
      ? before.rules.fields
          .map((field) => fieldEffect(field, wasItem, nowItem, node.id))
          .filter((effect): effect is FieldEffect<V> => effect !== null)
      : [];
  if (offered === null && switches.length === 0 && fields.length === 0) return null;
  return { placeId: node.id, offered, switches, fields };
}

/**
 * What `change` would do at each of `places` (the item's source and the
 * places below it, as the tree reads them), without writing. Places outside
 * the source's subtree are refused, not skipped: a host that reads the wrong
 * subtree hears it.
 */
export function previewChange<V = unknown>(
  state: InheritanceState<V>,
  places: readonly TenantTreeNode[],
  change: InheritanceChange<V>,
): InheritanceImpact<V> {
  const after = applyChange(state, change);
  const effects: Array<PlaceEffect<V>> = [];
  for (const node of places) {
    if (!pathIds(node).includes(state.source.sourceId)) {
      throw new TenantInheritanceError(
        'corrupt-read',
        `place "${node.id}" is not "${state.source.sourceId}" nor below it`,
      );
    }
    const effect = placeEffect(node, state, after);
    if (effect !== null) effects.push(effect);
  }
  const counts = { places: effects.length, added: 0, removed: 0, moves: 0, notices: 0, kept: 0, restored: 0, switched: 0 };
  for (const effect of effects) {
    if (effect.offered === 'added') counts.added += 1;
    if (effect.offered === 'removed') counts.removed += 1;
    if (effect.switches.length > 0) counts.switched += 1;
    for (const field of effect.fields) {
      if (field.kind === 'moves') counts.moves += 1;
      else if (field.kind === 'notice') counts.notices += 1;
      else if (field.kind === 'kept') counts.kept += 1;
      else counts.restored += 1;
    }
  }
  return { places: effects, counts };
}
