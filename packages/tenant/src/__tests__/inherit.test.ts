import { describe, expect, it } from 'vitest';

import {
  TenantInheritanceError,
  applyChange,
  isOffered,
  placesAboveOffered,
  previewChange,
  resolveItem,
  resolveSwitches,
  sameValue,
  type InheritanceRules,
  type InheritanceState,
  type ItemSource,
  type PlacedSwitch,
  type PlacedValue,
} from '../inherit';
import type { TenantTreeNode } from '../port';

/**
 * The pure half: resolution, switches and the preview over a fixed tree.
 *
 *   top                      (the source of item "a")
 *   ├── east                 (a group)
 *   │   ├── north            (a group inside a group)
 *   │   │   └── one          (a place)
 *   │   └── two              (a place)
 *   └── three                (a place)
 */
const NODES: TenantTreeNode[] = [
  { id: 'top', parentId: null, path: '/top/' },
  { id: 'east', parentId: 'top', path: '/top/east/' },
  { id: 'north', parentId: 'east', path: '/top/east/north/' },
  { id: 'one', parentId: 'north', path: '/top/east/north/one/' },
  { id: 'two', parentId: 'east', path: '/top/east/two/' },
  { id: 'three', parentId: 'top', path: '/top/three/' },
];
const node = (id: string): TenantTreeNode => NODES.find((n) => n.id === id) as TenantTreeNode;
const ids = (id: string): string[] => node(id).path.slice(1, -1).split('/');

const RULES: InheritanceRules = {
  fields: ['title', 'amount', 'paused'],
  switches: { changeAmount: true, changeTitle: false, pause: true },
  gates: { amount: 'changeAmount', title: 'changeTitle', paused: 'pause' },
};
const SOURCE: ItemSource = { sourceId: 'top', offeredAt: null, locked: [] };
const BASE: PlacedValue<unknown>[] = [
  { placeId: 'top', field: 'title', value: 'Plain' },
  { placeId: 'top', field: 'amount', value: 100 },
];

function state(over: Partial<InheritanceState> = {}): InheritanceState {
  return { rules: RULES, source: SOURCE, values: BASE, switches: [], ...over };
}
function at(id: string, s: InheritanceState = state()) {
  return resolveItem({ ...s, place: node(id) });
}

describe('per-field following', () => {
  it('follows: a value set at the source holds at every place below it', () => {
    for (const id of ['east', 'north', 'one', 'two', 'three']) {
      const item = at(id);
      expect(item.offered).toBe(true);
      expect(item.fields.amount).toEqual({ value: 100, from: 'top', following: true, inherited: 100 });
      expect(item.fields.title?.value).toBe('Plain');
    }
    expect(at('one').fields.paused).toEqual({ value: undefined, from: null, following: true, inherited: undefined });
  });

  it('overrides: a place that sets a field stops following that field only', () => {
    const s = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });
    const item = at('two', s);
    expect(item.fields.amount).toEqual({ value: 120, from: 'two', following: false, inherited: 100 });
    expect(item.fields.title).toMatchObject({ value: 'Plain', following: true });
    // A sibling is not touched.
    expect(at('three', s).fields.amount?.value).toBe(100);
  });

  it('a group override holds for every place below it, nearest first', () => {
    const s = state({
      values: [
        ...BASE,
        { placeId: 'east', field: 'amount', value: 90 },
        { placeId: 'one', field: 'amount', value: 80 },
      ],
    });
    expect(at('two', s).fields.amount).toMatchObject({ value: 90, from: 'east', following: true });
    expect(at('north', s).fields.amount).toMatchObject({ value: 90, from: 'east' });
    expect(at('one', s).fields.amount).toEqual({ value: 80, from: 'one', following: false, inherited: 90 });
    expect(at('three', s).fields.amount?.value).toBe(100);
  });

  it('back to following: dropping the own value makes the field follow again', () => {
    const own = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });
    const back = applyChange(own, { kind: 'value', placeId: 'two', field: 'amount', value: undefined });
    expect(at('two', back).fields.amount).toEqual({ value: 100, from: 'top', following: true, inherited: 100 });
    expect(own.values).toHaveLength(3); // the old state is not mutated
  });

  it('refuses a place outside the source and a path that does not end in the place', () => {
    const other = resolveItem.bind(null, { ...state(), place: { id: 'x', parentId: null, path: '/x/' } });
    expect(other).toThrow(TenantInheritanceError);
    expect(() => resolveItem({ ...state(), place: { id: 'one', parentId: 'top', path: '/top/two/' } })).toThrow(
      expect.objectContaining({ code: 'corrupt-read' }),
    );
  });
});

describe('switches with exceptions by place, the nearest wins', () => {
  const switches: PlacedSwitch[] = [
    { placeId: 'top', switchId: 'changeAmount', on: false }, // the general rule
    { placeId: 'east', switchId: 'changeAmount', on: true }, // a group's exception
    { placeId: 'north', switchId: 'changeAmount', on: false }, // an exception inside it
  ];

  it('resolves two levels of exceptions and says which place decided', () => {
    expect(resolveSwitches(ids('three'), switches, RULES.switches).changeAmount).toEqual({ on: false, from: 'top' });
    expect(resolveSwitches(ids('two'), switches, RULES.switches).changeAmount).toEqual({ on: true, from: 'east' });
    expect(resolveSwitches(ids('one'), switches, RULES.switches).changeAmount).toEqual({ on: false, from: 'north' });
  });

  it('falls back to the default where no place on the path sets a switch, and ignores unknown ones', () => {
    const resolved = resolveSwitches(ids('one'), [...switches, { placeId: 'one', switchId: 'nope', on: true }], RULES.switches);
    expect(resolved.changeTitle).toEqual({ on: false, from: null });
    expect(resolved.pause).toEqual({ on: true, from: null });
    expect(resolved).not.toHaveProperty('nope');
  });

  it('a place exception wins over its groups', () => {
    const resolved = resolveSwitches(ids('one'), [...switches, { placeId: 'one', switchId: 'changeAmount', on: true }], RULES.switches);
    expect(resolved.changeAmount).toEqual({ on: true, from: 'one' });
  });
});

describe('kept values', () => {
  const own = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });

  it('a switch turned off keeps the own value; turned on again restores it', () => {
    const off = applyChange(own, { kind: 'switch', placeId: 'top', switchId: 'changeAmount', on: false });
    expect(at('two', off).fields.amount).toEqual({
      value: 100,
      from: 'top',
      following: true,
      inherited: 100,
      kept: { value: 120, reason: 'switch-off' },
    });
    expect(off.values).toContainEqual({ placeId: 'two', field: 'amount', value: 120 });
    const on = applyChange(off, { kind: 'switch', placeId: 'top', switchId: 'changeAmount', on: undefined });
    expect(at('two', on).fields.amount).toMatchObject({ value: 120, from: 'two', following: false });
  });

  it('an item taken from a place keeps the own value and returns it when the item comes back', () => {
    const away = applyChange(own, { kind: 'offered', offeredAt: ['one', 'three'] });
    const item = at('two', away);
    expect(item.offered).toBe(false);
    expect(item.fields.amount?.kept).toEqual({ value: 120, reason: 'not-offered' });
    const back = applyChange(away, { kind: 'offered', offeredAt: null });
    expect(at('two', back)).toMatchObject({ offered: true, fields: { amount: { value: 120, from: 'two' } } });
  });

  it('a locked field applies the source value below it and keeps the own one', () => {
    const locked = applyChange(own, { kind: 'locked', locked: ['amount'] });
    expect(at('two', locked).fields.amount).toMatchObject({ value: 100, kept: { value: 120, reason: 'locked' } });
    // The source's own value is never held by its own lock.
    expect(at('top', locked).fields.amount).toMatchObject({ value: 100, from: 'top' });
  });

  it('the gate is the switch at the place that set the value', () => {
    const s = state({
      values: [...BASE, { placeId: 'east', field: 'amount', value: 90 }],
      switches: [{ placeId: 'east', switchId: 'changeAmount', on: false }, { placeId: 'two', switchId: 'changeAmount', on: true }],
    });
    // East's own value is held by east's switch: two follows the source, not east.
    expect(at('two', s).fields.amount).toMatchObject({ value: 100, from: 'top' });
  });
});

describe('the preview', () => {
  it('a source edit: followers move, overriders get a notice with before, after and their own', () => {
    const s = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });
    const impact = previewChange(s, NODES, { kind: 'value', placeId: 'top', field: 'amount', value: 110 });
    expect(impact.counts).toEqual({ places: 6, added: 0, removed: 0, moves: 5, notices: 1, kept: 0, restored: 0, switched: 0 });
    expect(impact.places.find((p) => p.placeId === 'two')).toEqual({
      placeId: 'two',
      offered: null,
      switches: [],
      fields: [{ field: 'amount', kind: 'notice', sourceBefore: 100, sourceAfter: 110, own: 120 }],
    });
    expect(impact.places.find((p) => p.placeId === 'one')?.fields).toEqual([
      { field: 'amount', kind: 'moves', before: 100, after: 110 },
    ]);
  });

  it('a place below a group that overrides is not reached by a source edit', () => {
    const s = state({ values: [...BASE, { placeId: 'east', field: 'amount', value: 90 }] });
    const impact = previewChange(s, NODES, { kind: 'value', placeId: 'top', field: 'amount', value: 110 });
    expect(impact.places.map((p) => p.placeId).sort()).toEqual(['east', 'three', 'top']);
    expect(impact.counts).toMatchObject({ moves: 2, notices: 1 });
  });

  it('no notice when the source lands on the place own value', () => {
    const s = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });
    const impact = previewChange(s, NODES, { kind: 'value', placeId: 'top', field: 'amount', value: 120 });
    expect(impact.places.find((p) => p.placeId === 'two')).toBeUndefined();
    expect(impact.counts.notices).toBe(0);
  });

  it('a rule change: switched places, kept values and their counts', () => {
    const s = state({
      values: [
        ...BASE,
        { placeId: 'one', field: 'amount', value: 80 },
        { placeId: 'two', field: 'amount', value: 120 },
      ],
    });
    const off = previewChange(s, NODES, { kind: 'switch', placeId: 'east', switchId: 'changeAmount', on: false });
    expect(off.counts).toEqual({ places: 4, added: 0, removed: 0, moves: 0, notices: 0, kept: 2, restored: 0, switched: 4 });
    expect(off.places.find((p) => p.placeId === 'one')).toEqual({
      placeId: 'one',
      offered: null,
      switches: [{ switchId: 'changeAmount', before: true, after: false }],
      fields: [{ field: 'amount', kind: 'kept', own: 80, after: 100 }],
    });
    const back = previewChange(applyChange(s, { kind: 'switch', placeId: 'east', switchId: 'changeAmount', on: false }), NODES, {
      kind: 'switch',
      placeId: 'east',
      switchId: 'changeAmount',
      on: undefined,
    });
    expect(back.counts).toMatchObject({ restored: 2, kept: 0, switched: 4 });
    expect(back.places.find((p) => p.placeId === 'two')?.fields).toEqual([
      { field: 'amount', kind: 'restored', before: 100, own: 120 },
    ]);
  });

  it('a reach change: places removed keep their values, places added get them back', () => {
    const s = state({ values: [...BASE, { placeId: 'two', field: 'amount', value: 120 }] });
    // Offered at north only: north and one keep it; east, two and three lose it.
    const smaller = previewChange(s, NODES, { kind: 'offered', offeredAt: ['north'] });
    expect(smaller.counts).toEqual({ places: 3, added: 0, removed: 3, moves: 0, notices: 0, kept: 1, restored: 0, switched: 0 });
    expect(smaller.places.map((p) => [p.placeId, p.offered])).toEqual([
      ['east', 'removed'],
      ['two', 'removed'],
      ['three', 'removed'],
    ]);
    const after = applyChange(s, { kind: 'offered', offeredAt: ['north'] });
    const larger = previewChange(after, NODES, { kind: 'offered', offeredAt: null });
    expect(larger.counts).toMatchObject({ added: 3, removed: 0, restored: 1 });
  });

  it('an edit of an own value lists the place, and a group edit lists the group and what it reaches', () => {
    const s = state({
      values: [
        ...BASE,
        { placeId: 'east', field: 'amount', value: 90 },
        { placeId: 'one', field: 'amount', value: 80 },
        { placeId: 'two', field: 'amount', value: 120 },
      ],
    });
    const ownEdit = previewChange(s, NODES, { kind: 'value', placeId: 'two', field: 'amount', value: 150 });
    expect(ownEdit.places).toEqual([
      { placeId: 'two', offered: null, switches: [], fields: [{ field: 'amount', kind: 'moves', before: 120, after: 150 }] },
    ]);
    expect(ownEdit.counts).toEqual({ places: 1, added: 0, removed: 0, moves: 1, notices: 0, kept: 0, restored: 0, switched: 0 });

    const group = previewChange(s, NODES, { kind: 'value', placeId: 'east', field: 'amount', value: 95 });
    expect(group.places.map((p) => [p.placeId, p.fields])).toEqual([
      ['east', [{ field: 'amount', kind: 'moves', before: 90, after: 95 }]],
      ['north', [{ field: 'amount', kind: 'moves', before: 90, after: 95 }]],
      ['one', [{ field: 'amount', kind: 'notice', sourceBefore: 90, sourceAfter: 95, own: 80 }]],
      ['two', [{ field: 'amount', kind: 'notice', sourceBefore: 90, sourceAfter: 95, own: 120 }]],
    ]);
    expect(group.counts).toMatchObject({ places: 4, moves: 2, notices: 2 });
  });

  it('refuses a place outside the source', () => {
    const outside = [...NODES, { id: 'x', parentId: null, path: '/x/' }];
    expect(() => previewChange(state(), outside, { kind: 'offered', offeredAt: null })).toThrow(
      expect.objectContaining({ code: 'corrupt-read' }),
    );
  });
});

describe('the reach: offeredAt names subtree roots', () => {
  const groupOverride = (offeredAt: string[]) =>
    state({ source: { ...SOURCE, offeredAt }, values: [...BASE, { placeId: 'east', field: 'amount', value: 90 }] });

  it('offering at a group offers at every place below it, and only there', () => {
    const s = state({ source: { ...SOURCE, offeredAt: ['east'] } });
    expect(['top', 'east', 'north', 'one', 'two'].map((id) => isOffered(s.source, ids(id)))).toEqual([true, true, true, true, true]);
    expect(isOffered(s.source, ids('three'))).toBe(false);
    expect(at('one', s).offered).toBe(true);
    const nowhere = { ...SOURCE, offeredAt: [] };
    expect(['top', 'east', 'one'].map((id) => isOffered(nowhere, ids(id)))).toEqual([true, false, false]);
    expect(['east', 'three'].map((id) => isOffered(SOURCE, ids(id)))).toEqual([true, true]);
  });

  it('a value set at a place under an offered group applies there', () => {
    const s = state({
      source: { ...SOURCE, offeredAt: ['east'] },
      values: [...BASE, { placeId: 'one', field: 'amount', value: 80 }],
    });
    expect(at('one', s).fields.amount).toEqual({ value: 80, from: 'one', following: false, inherited: 100 });
  });

  it('a group override reaches an offered place below it though the group is not listed', () => {
    const s = groupOverride(['one']);
    expect(at('one', s).fields.amount).toEqual({ value: 90, from: 'east', following: true, inherited: 90 });
    // A place below the group the item is not offered at follows the source.
    expect(at('two', s).fields.amount).toEqual({ value: 100, from: 'top', following: true, inherited: 100 });
    // At the group, its own value applies when the item is offered below it, and is kept when it is not.
    const group = resolveItem({ ...s, place: node('east'), offeredBelow: true });
    expect(group).toMatchObject({ offered: false, fields: { amount: { value: 90, from: 'east', following: false } } });
    expect(at('east', groupOverride(['three'])).fields.amount).toMatchObject({
      value: 100,
      kept: { value: 90, reason: 'not-offered' },
    });
  });

  it('placesAboveOffered names every place with an offered place below it', () => {
    expect([...placesAboveOffered(groupOverride(['one']).source, NODES)].sort()).toEqual(['east', 'north', 'top']);
    expect([...placesAboveOffered(groupOverride(['two', 'three']).source, NODES)].sort()).toEqual(['east', 'top']);
  });

  it('the preview of a group edit lists the group and the offered place below it', () => {
    const impact = previewChange(groupOverride(['one']), NODES, { kind: 'value', placeId: 'east', field: 'amount', value: 95 });
    expect(impact.places.map((p) => [p.placeId, p.fields.map((f) => f.kind)])).toEqual([
      ['east', ['moves']],
      ['north', ['moves']],
      ['one', ['moves']],
    ]);
  });

  it('offering at a group adds every place below it in the preview', () => {
    const s = state({ source: { ...SOURCE, offeredAt: ['three'] } });
    const impact = previewChange(s, NODES, { kind: 'offered', offeredAt: ['east', 'three'] });
    expect(impact.places.map((p) => [p.placeId, p.offered])).toEqual([
      ['east', 'added'],
      ['north', 'added'],
      ['one', 'added'],
      ['two', 'added'],
    ]);
    expect(impact.counts).toMatchObject({ added: 4, removed: 0 });
  });
});

describe('sameValue', () => {
  it('compares JSON-shaped values by content', () => {
    expect(sameValue({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameValue([1], { 0: 1 })).toBe(false);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
  });
});
