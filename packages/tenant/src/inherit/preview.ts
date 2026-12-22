/**
 * What a change would do, place by place, without writing anything: the
 * impact preview a host shows before it confirms, and the plan its
 * propagation applies after.
 *
 * Every place the item reaches is resolved before and after the change, and
 * the two are compared: a field that FOLLOWS moves to its new value, and so
 * does a field whose own value is edited; a field the place OVERRIDES stays
 * when what it would follow changes, and the place is due a notice carrying
 * the source's value before and after and its own; an own value that stops
 * applying is KEPT, one that applies again is RESTORED; the item may be
 * ADDED to or REMOVED from a place; a switch may flip.
 */
import type { TenantTreeNode } from '../port';
import {
  TenantInheritanceError,
  pathIds,
  placesAboveOffered,
  resolveItem,
  resolveSwitches,
  sameValue,
  type InheritanceRules,
  type ItemSource,
  type PlacedSwitch,
  type PlacedValue,
  type ResolvedField,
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
  /** The field's value at the place moves: the value it follows changed, or its own value was edited. */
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

/** Whether the place's own value applies in this resolution of a field. */
function ownApplies<V>(field: ResolvedField<V>, placeId: string): boolean {
  return field.from === placeId && !field.following;
}

/** The effect on a field whose own value applies before or after: kept, restored, its own edit (moves) or a notice. */
function ownEffect<V>(field: string, was: ResolvedField<V>, now: ResolvedField<V>, placeId: string): FieldEffect<V> | null {
  const ownBefore = ownApplies(was, placeId);
  const ownAfter = ownApplies(now, placeId);
  if (!ownAfter) return now.kept === undefined ? null : { field, kind: 'kept', own: now.kept.value, after: now.value };
  if (!ownBefore) return was.kept === undefined ? null : { field, kind: 'restored', before: was.value, own: now.value as V };
  if (!sameValue(was.value, now.value)) return { field, kind: 'moves', before: was.value, after: now.value };
  if (sameValue(was.inherited, now.inherited) || sameValue(now.value, now.inherited)) return null;
  return { field, kind: 'notice', sourceBefore: was.inherited, sourceAfter: now.inherited, own: now.value };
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
  if (ownApplies(was, placeId) || ownApplies(now, placeId)) {
    const effect = ownEffect(field, was, now, placeId);
    if (effect !== null || (ownApplies(was, placeId) && ownApplies(now, placeId))) return effect;
  }
  if (sameValue(was.value, now.value)) return null;
  return { field, kind: 'moves', before: was.value, after: now.value };
}

/** A state with the places that reach an offered place below them, read once per preview. */
interface Side<V> {
  state: InheritanceState<V>;
  above: ReadonlySet<string>;
}

function placeEffect<V>(node: TenantTreeNode, beforeSide: Side<V>, afterSide: Side<V>): PlaceEffect<V> | null {
  const before = beforeSide.state;
  const after = afterSide.state;
  const ids = pathIds(node);
  const wasItem = resolveItem({ ...before, place: node, offeredBelow: beforeSide.above.has(node.id) });
  const nowItem = resolveItem({ ...after, place: node, offeredBelow: afterSide.above.has(node.id) });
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
  // A place the item reaches neither before nor after (not offered there nor below it) has no fields to tell.
  const reached = wasItem.offered || nowItem.offered || beforeSide.above.has(node.id) || afterSide.above.has(node.id);
  const fields =
    reached
      ? before.rules.fields
          .map((field) => fieldEffect(field, wasItem, nowItem, node.id))
          .filter((effect): effect is FieldEffect<V> => effect !== null)
      : [];
  if (offered === null && switches.length === 0 && fields.length === 0) return null;
  return { placeId: node.id, offered, switches, fields };
}

/** The counts of a preview, by place and by field effect. */
function countEffects<V>(effects: readonly PlaceEffect<V>[]): InheritanceImpact<V>['counts'] {
  const counts = { places: effects.length, added: 0, removed: 0, moves: 0, notices: 0, kept: 0, restored: 0, switched: 0 };
  const key = { moves: 'moves', notice: 'notices', kept: 'kept', restored: 'restored' } as const;
  for (const effect of effects) {
    if (effect.offered === 'added') counts.added += 1;
    if (effect.offered === 'removed') counts.removed += 1;
    if (effect.switches.length > 0) counts.switched += 1;
    effect.fields.forEach((field) => {
      counts[key[field.kind]] += 1;
    });
  }
  return counts;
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
  const beforeSide: Side<V> = { state, above: placesAboveOffered(state.source, places) };
  const afterSide: Side<V> = { state: after, above: placesAboveOffered(after.source, places) };
  const effects: Array<PlaceEffect<V>> = [];
  for (const node of places) {
    if (!pathIds(node).includes(state.source.sourceId)) {
      throw new TenantInheritanceError(
        'corrupt-read',
        `place "${node.id}" is not "${state.source.sourceId}" nor below it`,
      );
    }
    const effect = placeEffect(node, beforeSide, afterSide);
    if (effect !== null) effects.push(effect);
  }
  return { places: effects, counts: countEffects(effects) };
}
