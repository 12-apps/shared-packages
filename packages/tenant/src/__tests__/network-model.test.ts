/**
 * The network screens' pure helpers (FUT-8348): the tree and its counts,
 * where a place may sit, where a refusal is drawn, and the local apply.
 */
import { describe, expect, it } from 'vitest';

import {
  applyDelete,
  applyPatch,
  buildTree,
  findNode,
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
});
