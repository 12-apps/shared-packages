/**
 * The network's one tree model (FUT-9271): children, "holds rows", the
 * subtree walk and the counts, whatever a place's kind, a unit under a unit
 * at any depth included.
 */
import { describe, expect, it } from 'vitest';

import {
  buildTree,
  findNode,
  foldsRow,
  holdsRows,
  isContainer,
  opensRow,
  pathTo,
  rowUnitCount,
  rowUnits,
  unitsIn,
  unitsUnder,
  walk,
} from '../network/tree-model';
import { NESTED } from './network-overview-fixtures';
import { PLACES } from './network-screen-fixtures';

const nestedTree = () => buildTree(NESTED);
const nested = (id: string) => {
  const found = findNode(nestedTree(), id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe('the tree model', () => {
  it('walks every place depth first in the server order, each with its depth', () => {
    expect(walk(nestedTree()).map(({ node, depth }) => `${node.place.id}@${depth}`)).toEqual([
      'net@0',
      'hotel@1',
      'rest-a@2',
      'bar@3',
      'rest-b@2',
      'south@1',
      'u3@2',
    ]);
  });

  it('gives the path from the top down to a place, the place last', () => {
    expect(pathTo(nestedTree(), 'bar')?.map((node) => node.place.id)).toEqual(['net', 'hotel', 'rest-a', 'bar']);
    expect(pathTo(nestedTree(), 'nowhere')).toBeUndefined();
  });

  it('totals the units of every top', () => {
    expect(unitsIn(nestedTree())).toBe(5);
    expect(unitsIn(buildTree(PLACES))).toBe(3);
    expect(unitsIn([])).toBe(0);
  });

  it('keeps a network and a group containers, a unit not, whatever each holds', () => {
    expect(isContainer(nested('net'))).toBe(true);
    expect(isContainer(nested('south'))).toBe(true);
    expect(isContainer(nested('hotel'))).toBe(false);
    const empty = findNode(buildTree(PLACES), 'leaf');
    expect(empty && isContainer(empty)).toBe(true);
    expect(empty && holdsRows(empty)).toBe(false);
  });
});

describe('a unit under a unit (FUT-9271)', () => {
  it('gives a unit its units as children, at every depth', () => {
    expect(nested('hotel').children.map((child) => child.place.id)).toEqual(['rest-a', 'rest-b']);
    expect(nested('rest-a').children.map((child) => child.place.id)).toEqual(['bar']);
    expect(nested('hotel')).toMatchObject({ units: 4, groups: 0 });
    expect(nested('rest-a')).toMatchObject({ units: 2, groups: 0 });
    expect(nested('net')).toMatchObject({ units: 5, groups: 1 });
  });

  it('says a unit holding units holds rows, opens and folds; a unit with none does neither', () => {
    for (const id of ['hotel', 'rest-a']) {
      expect([holdsRows(nested(id)), opensRow(nested(id)), foldsRow(nested(id))]).toEqual([true, true, true]);
    }
    for (const id of ['bar', 'rest-b', 'u3']) {
      expect([holdsRows(nested(id)), opensRow(nested(id)), foldsRow(nested(id))]).toEqual([false, false, false]);
    }
  });

  it('never folds the network, and opens an empty group without folding it', () => {
    expect(foldsRow(nested('net'))).toBe(false);
    expect(opensRow(nested('net'))).toBe(true);
    const empty = findNode(buildTree(PLACES), 'leaf');
    expect(empty && [opensRow(empty), foldsRow(empty)]).toEqual([true, false]);
  });

  it('counts the units under a unit in its subtree, and names no count on its row', () => {
    expect(unitsUnder([nested('hotel')])).toEqual(['hotel', 'rest-a', 'bar', 'rest-b']);
    expect(rowUnitCount(nested('hotel'))).toBeUndefined();
    expect(rowUnitCount(nested('net'))).toBe(5);
    expect(rowUnitCount(nested('south'))).toBe(1);
  });

  it('covers only the unit itself in its row figures, every unit at any depth in a container row', () => {
    expect(rowUnits(nested('hotel'))).toEqual(['hotel']);
    expect(rowUnits(nested('rest-a'))).toEqual(['rest-a']);
    expect(rowUnits(nested('net'))).toEqual(['hotel', 'rest-a', 'bar', 'rest-b', 'u3']);
  });
});
