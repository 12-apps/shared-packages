/**
 * The network screens' pure helpers (FUT-8348): the tree and its counts,
 * where a place may sit, where a refusal is drawn, and the local apply.
 */
import { describe, expect, it } from 'vitest';

import {
  applyCreate,
  applyDelete,
  applyPatch,
  buildTree,
  findNode,
  moveChoices,
  networkOf,
  networksToCreateIn,
  parentChoices,
  problemSpot,
} from '../network/screen/model';
import { PLACES } from './network-screen-fixtures';

const tree = () => buildTree(PLACES);
const node = (id: string) => {
  const found = findNode(tree(), id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe('buildTree', () => {
  it('counts the units and groups under each place, at any depth', () => {
    expect(tree().map((top) => top.place.id)).toEqual(['net']);
    expect(node('net')).toMatchObject({ units: 3, groups: 5 });
    expect(node('north')).toMatchObject({ units: 2, groups: 1 });
    expect(node('empty')).toMatchObject({ units: 0, groups: 1 });
    expect(node('leaf')).toMatchObject({ units: 0, groups: 0 });
  });

  it('makes a place whose parent is missing a top row', () => {
    const tops = buildTree(PLACES.filter((place) => place.id !== 'north'));
    expect(tops.map((top) => top.place.id).sort()).toEqual(['net', 'north-a', 'u1']);
  });
});

describe('parentChoices', () => {
  it('offers the network and its groups, never a unit', () => {
    expect(parentChoices(node('net')).map((choice) => choice.id)).toEqual([
      'net',
      'north',
      'north-a',
      'empty',
      'empty-in',
      'leaf',
    ]);
  });

  it('never offers the moving group nor anything inside it', () => {
    const ids = parentChoices(node('net'), 'north').map((choice) => choice.id);
    expect(ids).not.toContain('north');
    expect(ids).not.toContain('north-a');
    expect(ids).toContain('empty');
  });

  it('offers only what the caller manages', () => {
    const places = PLACES.map((place) => ({ ...place, canManage: place.id === 'leaf' }));
    const [net] = buildTree(places);
    expect(parentChoices(net!).map((choice) => choice.id)).toEqual(['leaf']);
    expect(networksToCreateIn(buildTree(places.map((place) => ({ ...place, canManage: false }))))).toEqual([]);
  });
});

describe('a top that is a group (a grant on it)', () => {
  const granted = () => buildTree(PLACES.filter((place) => ['north', 'u1', 'north-a', 'u2'].includes(place.id)));

  it('is the scope of its own places, and a place to create in', () => {
    const tops = granted();
    expect(networkOf(tops, 'north-a')?.place.id).toBe('north');
    expect(networksToCreateIn(tops).map((top) => top.place.id)).toEqual(['north']);
  });

  it('offers no move for the top group, and moves inside it for the rest', () => {
    const [north] = granted();
    expect(moveChoices(north!, 'north')).toBeUndefined();
    expect(moveChoices(north!, 'north-a')?.map((choice) => [choice.id, choice.kind])).toEqual([['north', 'group']]);
  });

  it('still shows a parent the caller may not choose, so the field is never empty', () => {
    const places = PLACES.map((place) => ({ ...place, canManage: place.id !== 'net' }));
    const [net] = buildTree(places);
    expect(moveChoices(net!, 'leaf')?.[0]).toEqual({ id: 'net', kind: 'network', name: 'Net', depth: 0 });
  });
});

describe('problemSpot', () => {
  const at = (path: string, code: Parameters<typeof problemSpot>[0]['code']) => ({ path, code, message: 'm' });

  it('draws a parent problem at "where it sits" and a name problem at the name', () => {
    expect(problemSpot(at('rows[0].parentId', 'cycle'), true)).toBe('parent');
    expect(problemSpot(at('rows[0].name', 'invalid'), false)).toBe('name');
    expect(problemSpot(at('rows[0].address', 'address-taken'), false)).toBe('name');
  });

  it('draws a move refused for a taken address at "where it sits"', () => {
    expect(problemSpot(at('rows[0].address', 'address-taken'), true)).toBe('parent');
    expect(problemSpot(at('rows[0].code', 'code-taken'), true)).toBe('parent');
  });

  it('draws anything else on the panel', () => {
    expect(problemSpot(at('id', 'forbidden'), false)).toBe('panel');
  });
});

describe('apply', () => {
  it('a delete takes everything under the deleted place, even unnamed', () => {
    const ids = applyDelete(PLACES, ['north']).map((place) => place.id);
    expect(ids).not.toContain('north');
    expect(ids).not.toContain('north-a');
    expect(ids).not.toContain('u2');
    expect(ids).toContain('empty');
  });

  it('a patch changes only the named place', () => {
    const after = applyPatch(PLACES, 'leaf', { name: 'Leaf 2', parentId: 'north' });
    expect(after.find((place) => place.id === 'leaf')).toMatchObject({ name: 'Leaf 2', parentId: 'north' });
    expect(after.find((place) => place.id === 'empty')?.name).toBe('Empty');
  });

  it('a create of a place already held replaces it, so its row is drawn once', () => {
    const made = { id: 'g', parentId: 'leaf', kind: 'group' as const, name: 'G', address: 'g', code: null, canManage: true };
    const once = applyCreate(PLACES, made);
    const twice = applyCreate(once, { ...made, name: 'G 2' });
    expect(twice.filter((place) => place.id === 'g')).toEqual([{ ...made, name: 'G 2' }]);
    expect(twice).toHaveLength(PLACES.length + 1);
  });
});
