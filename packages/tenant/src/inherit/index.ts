/**
 * `@12-apps/tenant/inherit` — inheritance down the tenant tree: a value set at
 * a place holds below it, followed or overridden field by field; switches set
 * per place where the nearest wins; own values kept, never deleted, when they
 * stop applying; and the preview of what a change would do, place by place.
 *
 * The package stores nothing: the host keeps every value, switch and item in
 * its own tables and reaches them through `TenantInheritancePort`. Every read
 * is ONE port call; the writes run on the caller's transaction. No word of
 * the host's domain: fields and switches are the host's names.
 */
import type { TenantTree } from '../tree';
import type { TenantTreeNode } from '../port';
import { TenantConfigError } from '../validate';
import {
  TenantInheritanceError,
  assertName,
  isOffered,
  pathIds,
  placesAboveOffered,
  resolveItem,
  resolveSwitches,
  type InheritanceRules,
  type ItemSource,
  type PlacedSwitch,
  type PlacedValue,
  type ResolvedItem,
  type ResolvedSwitch,
} from './core';
import { previewChange, type InheritanceChange, type InheritanceImpact } from './preview';

export {
  TenantInheritanceError,
  isOffered,
  placesAboveOffered,
  resolveItem,
  resolveSwitches,
  sameValue,
  type InheritanceRules,
  type ItemSource,
  type KeptReason,
  type PlacedSwitch,
  type PlacedValue,
  type ResolveInput,
  type ResolvedField,
  type ResolvedItem,
  type ResolvedSwitch,
  type TenantInheritanceErrorCode,
} from './core';
export {
  applyChange,
  previewChange,
  type FieldEffect,
  type InheritanceChange,
  type InheritanceImpact,
  type InheritanceState,
  type PlaceEffect,
} from './preview';

/**
 * Where the host keeps items, values and switches. Every read is ONE call;
 * every write runs on the caller's transaction and never opens its own.
 */
export interface TenantInheritancePort<V = unknown, Tx = unknown> {
  /** The item's source, reach and locks, or null when no item has the id. One read. */
  itemSource(itemId: string, tx?: Tx): Promise<ItemSource | null>;
  /** Every value set for the item, at any place. One read. */
  itemValues(itemId: string, tx?: Tx): Promise<PlacedValue<V>[]>;
  /** Every switch set at any of `placeIds`. One read. */
  switchesAt(placeIds: readonly string[], tx?: Tx): Promise<PlacedSwitch[]>;
  /** Set the item's value for `field` at `placeId`, replacing what that place had. */
  setValue(itemId: string, placeId: string, field: string, value: V, tx: Tx): Promise<void>;
  /** Drop the item's value for `field` at `placeId`; true when there was one. */
  dropValue(itemId: string, placeId: string, field: string, tx: Tx): Promise<boolean>;
}

export const TENANT_INHERITANCE_PORT_METHODS = [
  'itemSource',
  'itemValues',
  'switchesAt',
  'setValue',
  'dropValue',
] as const satisfies readonly (keyof TenantInheritancePort)[];

/** Everything `createTenantInheritance` needs; every key is required. */
export interface TenantInheritanceConfig<V = unknown, Tx = unknown> extends InheritanceRules {
  /** The tenant tree the places live in. */
  tree: TenantTree<Tx>;
  port: TenantInheritancePort<V, Tx>;
}

export interface TenantInheritance<V = unknown, Tx = unknown> {
  /** The configured fields, switches and gates, frozen. */
  rules: Readonly<InheritanceRules>;
  /** The item at a place: offered or not, each field's value, where it comes from, and any kept value. */
  resolve(itemId: string, placeId: string, tx?: Tx): Promise<ResolvedItem<V>>;
  /** Every switch at a place, with the place that decided it (null: the default). */
  switchesOf(placeId: string, tx?: Tx): Promise<Record<string, ResolvedSwitch>>;
  /**
   * Set a field at a place: at the item's source, the source's own edit; below
   * it, an override of that field only. Refused below the source when the item
   * locks the field, is not offered at the place, or the field's switch is off
   * there.
   */
  set(itemId: string, placeId: string, field: string, value: V, tx: Tx): Promise<void>;
  /** Back to following: drop the place's own value for the field. False when it had none. */
  follow(itemId: string, placeId: string, field: string, tx: Tx): Promise<boolean>;
  /** What a change would do at the item's source and every place below it. Writes nothing. */
  preview(itemId: string, change: InheritanceChange<V>, tx?: Tx): Promise<InheritanceImpact<V>>;
}

function validateFields(fields: unknown): Set<string> {
  if (!Array.isArray(fields) || fields.length === 0) {
    throw new TenantConfigError('inheritance.fields', 'must be a non-empty array');
  }
  const seen = new Set<string>();
  fields.forEach((field: unknown, index) => {
    if (typeof field !== 'string' || field === '') {
      throw new TenantConfigError(`inheritance.fields[${index}]`, 'must be a non-empty string');
    }
    if (seen.has(field)) throw new TenantConfigError(`inheritance.fields[${index}]`, `repeats "${field}"`);
    seen.add(field);
  });
  return seen;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSwitches(switches: unknown): void {
  if (!isPlainObject(switches)) {
    throw new TenantConfigError('inheritance.switches', 'must be an object of switch defaults');
  }
  for (const [name, on] of Object.entries(switches)) {
    if (typeof on !== 'boolean') throw new TenantConfigError(`inheritance.switches.${name}`, 'must be a boolean');
  }
}

function validateGates(gates: unknown, fields: ReadonlySet<string>, switches: Record<string, unknown>): void {
  if (!isPlainObject(gates)) {
    throw new TenantConfigError('inheritance.gates', 'must be an object of field to switch');
  }
  for (const [field, gate] of Object.entries(gates)) {
    if (!fields.has(field)) throw new TenantConfigError(`inheritance.gates.${field}`, 'names a field inheritance.fields does not list');
    if (typeof gate !== 'string' || !Object.prototype.hasOwnProperty.call(switches, gate)) {
      throw new TenantConfigError(`inheritance.gates.${field}`, `names "${String(gate)}", a switch inheritance.switches does not list`);
    }
  }
}

function validateRules(config: Record<string, unknown>): InheritanceRules {
  const { fields, switches, gates } = config;
  const seen = validateFields(fields);
  validateSwitches(switches);
  validateGates(gates, seen, switches as Record<string, unknown>);
  return Object.freeze({
    fields: Object.freeze([...(fields as string[])]),
    switches: Object.freeze({ ...(switches as Record<string, boolean>) }),
    gates: Object.freeze({ ...(gates as Record<string, string>) }),
  });
}

/** Refuse a port that lacks a method, naming it. */
export function validateInheritancePort(port: unknown): void {
  if (typeof port !== 'object' || port === null) {
    throw new TenantConfigError('inheritance.port', 'is required and missing');
  }
  for (const method of TENANT_INHERITANCE_PORT_METHODS) {
    if (typeof (port as Record<string, unknown>)[method] !== 'function') {
      throw new TenantConfigError(`inheritance.port.${method}`, 'must be a function');
    }
  }
}

/** Validate the config at startup: a missing or wrong key throws `TenantConfigError` naming it. */
export function validateInheritance(config: unknown): InheritanceRules {
  if (typeof config !== 'object' || config === null) {
    throw new TenantConfigError('inheritance', 'must be an object');
  }
  const bag = config as Record<string, unknown>;
  const tree = bag.tree as Partial<TenantTree> | undefined;
  if (typeof tree?.ancestorsOf !== 'function' || typeof tree.descendantsOf !== 'function' || typeof tree.nodeOf !== 'function') {
    throw new TenantConfigError('inheritance.tree', 'must be the tenant tree (createTenantTree)');
  }
  validateInheritancePort(bag.port);
  return validateRules(bag);
}

/** Answer the read's rows, refusing any for a place or switch the call did not ask about. */
function onlyAsked(placeIds: readonly string[], switches: readonly PlacedSwitch[]): PlacedSwitch[] {
  const asked = new Set(placeIds);
  for (const placed of switches) {
    if (!asked.has(placed.placeId)) {
      throw new TenantInheritanceError('corrupt-read', `the switches read answered place "${placed.placeId}", not asked for`);
    }
  }
  return [...switches];
}

function assertField(rules: InheritanceRules, field: string): void {
  assertName('a field', field);
  if (!rules.fields.includes(field)) throw new TenantInheritanceError('unknown-field', `"${field}" is not a configured field`);
}

/** Refuse a change naming a field, switch or place id the preview cannot know. */
function assertChange<V>(rules: InheritanceRules, change: InheritanceChange<V>): void {
  if (change.kind === 'value') {
    assertField(rules, change.field);
    assertName('a place id', change.placeId);
  }
  if (change.kind === 'switch') {
    assertName('a place id', change.placeId);
    if (!Object.prototype.hasOwnProperty.call(rules.switches, change.switchId)) {
      throw new TenantInheritanceError('unknown-switch', `"${change.switchId}" is not a configured switch`);
    }
  }
}

/**
 * Refuse an override below the source: a locked field, a place the item
 * reaches neither there nor below it, or the field's switch off there.
 */
function assertOverride(
  rules: InheritanceRules,
  read: { source: ItemSource; ids: readonly string[]; switches: readonly PlacedSwitch[]; offeredBelow: boolean },
  itemId: string,
  field: string,
): void {
  const { source, ids, switches } = read;
  const placeId = ids[ids.length - 1] as string;
  if (source.locked.includes(field)) throw new TenantInheritanceError('locked', `item "${itemId}" locks "${field}"`);
  if (!isOffered(source, ids) && !read.offeredBelow) {
    throw new TenantInheritanceError('not-offered', `item "${itemId}" is not offered at "${placeId}" nor below it`);
  }
  const gate = rules.gates[field];
  if (gate !== undefined && resolveSwitches(ids, switches, rules.switches)[gate]?.on !== true) {
    throw new TenantInheritanceError('forbidden', `"${gate}" is off at "${placeId}", so "${field}" follows`);
  }
}

/** The reads every call starts from: the item's source, a place, and both at once. */
function readsOf<V, Tx>(tree: TenantInheritanceConfig<V, Tx>['tree'], port: TenantInheritanceConfig<V, Tx>['port']) {
  async function sourceOf(itemId: string, tx: Tx | undefined): Promise<ItemSource> {
    assertName('an item id', itemId);
    const source = await port.itemSource(itemId, tx);
    if (source === null) throw new TenantInheritanceError('unknown-item', `no item "${itemId}"`);
    return source;
  }

  async function placeOf(placeId: string, tx: Tx | undefined): Promise<TenantTreeNode> {
    assertName('a place id', placeId);
    const node = await (tree.nodeOf as NonNullable<TenantTree<Tx>['nodeOf']>)(placeId, tx);
    if (node === null) throw new TenantInheritanceError('outside', `no place "${placeId}"`);
    return node;
  }

  /**
   * Whether the item is offered at a place below `placeId`, read only for a
   * place the item is not offered at itself, and only when the reach is a
   * list: the subtree below the place is read then.
   */
  async function offeredBelowOf(source: ItemSource, ids: readonly string[], tx: Tx | undefined): Promise<boolean> {
    if (isOffered(source, ids) || source.offeredAt === null || source.offeredAt.length === 0) return false;
    const placeId = ids[ids.length - 1] as string;
    return placesAboveOffered(source, await tree.descendantsOf(placeId, tx)).has(placeId);
  }

  async function readAt(itemId: string, placeId: string, tx: Tx | undefined) {
    const [source, place] = await Promise.all([sourceOf(itemId, tx), placeOf(placeId, tx)]);
    const ids = pathIds(place);
    if (!ids.includes(source.sourceId)) {
      throw new TenantInheritanceError('outside', `place "${placeId}" is not "${source.sourceId}" nor below it`);
    }
    const [values, switches, offeredBelow] = await Promise.all([
      port.itemValues(itemId, tx),
      port.switchesAt(ids, tx),
      offeredBelowOf(source, ids, tx),
    ]);
    return { source, place, ids, values, switches: onlyAsked(ids, switches), offeredBelow };
  }

  return { sourceOf, placeOf, readAt };
}

export function createTenantInheritance<V = unknown, Tx = unknown>(
  config: TenantInheritanceConfig<V, Tx>,
): TenantInheritance<V, Tx> {
  const rules = validateInheritance(config);
  const { tree, port } = config;
  const { sourceOf, placeOf, readAt } = readsOf(tree, port);

  return {
    rules,

    async resolve(itemId, placeId, tx) {
      const { source, place, values, switches, offeredBelow } = await readAt(itemId, placeId, tx);
      return resolveItem({ rules, source, place, values, switches, offeredBelow });
    },

    async switchesOf(placeId, tx) {
      const ids = pathIds(await placeOf(placeId, tx));
      return resolveSwitches(ids, onlyAsked(ids, await port.switchesAt(ids, tx)), rules.switches);
    },

    async set(itemId, placeId, field, value, tx) {
      assertField(rules, field);
      const read = await readAt(itemId, placeId, tx);
      if (placeId !== read.source.sourceId) assertOverride(rules, read, itemId, field);
      await port.setValue(itemId, placeId, field, value, tx);
    },

    async follow(itemId, placeId, field, tx) {
      assertField(rules, field);
      const source = await sourceOf(itemId, tx);
      const ids = pathIds(await placeOf(placeId, tx));
      if (!ids.includes(source.sourceId) || placeId === source.sourceId) {
        throw new TenantInheritanceError('outside', `place "${placeId}" is not below "${source.sourceId}"`);
      }
      return port.dropValue(itemId, placeId, field, tx);
    },

    async preview(itemId, change, tx) {
      assertChange(rules, change);
      const source = await sourceOf(itemId, tx);
      const [top, below, values] = await Promise.all([
        placeOf(source.sourceId, tx),
        tree.descendantsOf(source.sourceId, tx),
        port.itemValues(itemId, tx),
      ]);
      const places = [top, ...below];
      if (change.kind === 'value' && !places.some((node) => node.id === change.placeId)) {
        throw new TenantInheritanceError('outside', `place "${change.placeId}" is not "${source.sourceId}" nor below it`);
      }
      // Switches of the source's ancestors hold below it too: read the whole reach's paths.
      const placeIds = [...new Set(places.flatMap((node) => pathIds(node)))];
      const switches = onlyAsked(placeIds, await port.switchesAt(placeIds, tx));
      return previewChange({ rules, source, values, switches }, places, change);
    },
  };
}
