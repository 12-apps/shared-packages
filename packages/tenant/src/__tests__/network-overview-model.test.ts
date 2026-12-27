/**
 * The overview frame's pure half (FUT-8361): the open place and its path, a
 * figure summed at any depth, the group that starts open, and the notices
 * grouped by unit in order of urgency, with "more" from seven units on.
 */
import { describe, expect, it } from 'vitest';

import { findNode, buildTree, foldsRow, opensRow } from '../network/screen/model';
import {
  firstOpen,
  noticeGroups,
  openPlace,
  rowFigure,
  shownGroups,
  sumUnder,
  unitsUnder,
} from '../network/overview/model';
import { NESTED, NESTED_VALUES, PLACES, TWO_TOPS, UNITS_ONLY, URGENCY, VALUES, notice, place } from './network-overview-fixtures';

const node = (id: string) => {
  const found = findNode(buildTree(PLACES), id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe('openPlace', () => {
  it('opens the top with no place asked, as the root', () => {
    const open = openPlace(PLACES);
    expect(open?.node?.place.id).toBe('net');
    expect(open?.root).toBe(true);
    expect(open?.path.map((each) => each.place.id)).toEqual(['net']);
  });

  it('opens a group at any depth with the path from the top down to it', () => {
    const open = openPlace(PLACES, 'north-a');
    expect(open?.root).toBe(false);
    expect(open?.path.map((each) => each.place.id)).toEqual(['net', 'north', 'north-a']);
  });

  it('falls back to the top for a unit or an id not in the places', () => {
    expect(openPlace(PLACES, 'u1')?.node?.place.id).toBe('net');
    expect(openPlace(PLACES, 'gone')?.node?.place.id).toBe('net');
  });

  it('has nothing to open with no place at all', () => {
    expect(openPlace([])).toBeUndefined();
  });

  it('shows every top for a grant at two groups: both as rows, both in the figures', () => {
    const open = openPlace(TWO_TOPS);
    expect(open?.node).toBeUndefined();
    expect(open?.root).toBe(true);
    expect(open?.path).toEqual([]);
    expect(open?.rows.map((row) => row.place.id)).toEqual(['north', 'south']);
    expect(open && sumUnder(open.scope, VALUES, 'sales')).toEqual({ total: 180, units: 3, given: true });
    expect(open && unitsUnder(open.scope)).toEqual(['u1', 'u2', 'u3']);
  });

  it('opens one of two tops as a group, not as the root', () => {
    const open = openPlace(TWO_TOPS, 'south');
    expect(open?.node?.place.id).toBe('south');
    expect(open?.root).toBe(false);
    expect(open?.path.map((each) => each.place.id)).toEqual(['south']);
    expect(openPlace(TWO_TOPS, 'u1')?.node).toBeUndefined();
  });

  it('shows the units of a grant at units only as rows, never an empty network', () => {
    const open = openPlace(UNITS_ONLY);
    expect(open?.node).toBeUndefined();
    expect(open?.rows.map((row) => row.place.id)).toEqual(['u1', 'u3']);
    expect(open && sumUnder(open.scope, VALUES, 'sales')).toEqual({ total: 130, units: 2, given: true });
    expect(openPlace([place('u9', null, 'unit', 'Lone')])?.rows.map((row) => row.place.id)).toEqual(['u9']);
  });
});

describe('sumUnder', () => {
  it('sums a figure over every unit under a place, at any depth', () => {
    expect(sumUnder([node('net')], VALUES, 'sales')).toEqual({ total: 180, units: 4, given: true });
    expect(sumUnder([node('north')], VALUES, 'sales')).toEqual({ total: 150, units: 2, given: true });
    expect(sumUnder([node('north-a')], VALUES, 'waiting')).toEqual({ total: 2, units: 1, given: true });
    expect(sumUnder([node('net')], VALUES, 'up')).toEqual({ total: 2, units: 4, given: true });
  });

  it('counts a unit with no number as 0 and says when none was given', () => {
    expect(sumUnder([node('u4')], VALUES, 'sales')).toEqual({ total: 0, units: 1, given: false });
    expect(sumUnder([node('hollow')], VALUES, 'sales')).toEqual({ total: 0, units: 0, given: false });
    expect(sumUnder([node('u1')], { u1: { sales: Number.NaN } }, 'sales')).toEqual({ total: 0, units: 1, given: false });
  });

  it('lists the units under a place in the tree order', () => {
    expect(unitsUnder([node('net')])).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(unitsUnder([node('u3')])).toEqual(['u3']);
  });
});

describe('firstOpen', () => {
  it('opens only the first group directly under the open place', () => {
    expect([...firstOpen(node('net').children)]).toEqual(['north']);
    expect([...firstOpen(node('north').children)]).toEqual(['north-a']);
  });

  it('opens nothing where there is no group', () => {
    expect(firstOpen(node('south').children).size).toBe(0);
  });

  it('opens the first of several tops', () => {
    expect([...firstOpen(buildTree(TWO_TOPS))]).toEqual(['north']);
    expect(firstOpen(buildTree(UNITS_ONLY)).size).toBe(0);
  });
});

describe('a unit under a unit (FUT-9154)', () => {
  const nested = (id: string) => {
    const found = findNode(buildTree(NESTED), id);
    if (!found) throw new Error(`no ${id}`);
    return found;
  };

  it('gives a unit with units under it a row that opens, at any depth, and a unit with none a row that does not', () => {
    expect(opensRow(nested('hotel'))).toBe(true);
    expect(opensRow(nested('rest-a'))).toBe(true);
    expect(opensRow(nested('bar'))).toBe(false);
    expect(opensRow(nested('rest-b'))).toBe(false);
    expect(opensRow(nested('south'))).toBe(true);
    expect(opensRow(node('hollow'))).toBe(true);
  });

  it('folds in the switcher only a row holding rows that is not the network (FUT-9270)', () => {
    expect(foldsRow(nested('hotel'))).toBe(true);
    expect(foldsRow(nested('rest-a'))).toBe(true);
    expect(foldsRow(nested('bar'))).toBe(false);
    expect(foldsRow(node('hollow'))).toBe(false);
    expect(foldsRow(node('net'))).toBe(false);
  });

  it('shows a unit row its own numbers only, never its units summed in, as its own screen does', () => {
    expect(rowFigure(nested('hotel'), NESTED_VALUES, 'waiting')).toEqual({ total: 1, units: 1, given: true });
    expect(rowFigure(nested('rest-a'), NESTED_VALUES, 'sales')).toEqual({ total: 4, units: 1, given: true });
    expect(rowFigure(nested('bar'), NESTED_VALUES, 'waiting')).toEqual({ total: 3, units: 1, given: true });
    expect(rowFigure(nested('rest-b'), NESTED_VALUES, 'sales')).toEqual({ total: 0, units: 1, given: false });
  });

  it('keeps a unit with units under it but no numbers of its own as given none', () => {
    expect(rowFigure(nested('hotel'), { 'rest-a': { sales: 4 } }, 'sales')).toEqual({ total: 0, units: 1, given: false });
  });

  it('sums every unit at every depth for a group row and the figures, the hotel and its restaurants alike', () => {
    expect(rowFigure(nested('net'), NESTED_VALUES, 'waiting')).toEqual({ total: 6, units: 5, given: true });
    expect(sumUnder([nested('net')], NESTED_VALUES, 'sales')).toEqual({ total: 45, units: 5, given: true });
    expect(unitsUnder([nested('net')])).toEqual(['hotel', 'rest-a', 'bar', 'rest-b', 'u3']);
  });

  it('starts the first row that opens open, a unit with units under it included', () => {
    expect([...firstOpen(nested('net').children)]).toEqual(['hotel']);
    expect([...firstOpen(nested('hotel').children)]).toEqual(['rest-a']);
    expect(firstOpen(nested('rest-a').children).size).toBe(0);
  });
});

describe('noticeGroups', () => {
  it('groups by unit, the unit once, the most urgent unit and notice first', () => {
    const notices = [
      notice('n1', 'u1', 'out'),
      notice('n2', 'u3', 'till'),
      notice('n3', 'u1', 'late'),
      notice('n4', 'u2', 'closed'),
      notice('n5', 'u4', 'late'),
    ];
    const groups = noticeGroups([node('net')], notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u1', 'u4', 'u2', 'u3']);
    expect(groups[0]?.notices.map((each) => each.id)).toEqual(['n3', 'n1']);
  });

  it('keeps only the units under the open place, and drops notices on other places', () => {
    const notices = [notice('n1', 'u1', 'late'), notice('n2', 'u3', 'late'), notice('n3', 'north', 'late'), notice('n4', 'gone', 'late')];
    const groups = noticeGroups([node('north')], notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u1']);
  });

  it('takes the notices of every top in a grant at two groups', () => {
    const notices = [notice('n1', 'u3', 'late'), notice('n2', 'u1', 'till'), notice('n3', 'u4', 'late')];
    const groups = noticeGroups(buildTree(TWO_TOPS), notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u3', 'u1']);
  });

  it('puts a kind the host did not rank last, ties in the order given', () => {
    const notices = [notice('n1', 'u2', 'odd'), notice('n2', 'u2', 'other'), notice('n3', 'u1', 'out')];
    const groups = noticeGroups([node('net')], notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u1', 'u2']);
    expect(groups[1]?.notices.map((each) => each.id)).toEqual(['n1', 'n2']);
  });
});

describe('shownGroups', () => {
  const list = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

  it('shows six whole, with no "more"', () => {
    expect(shownGroups(list(6), false)).toEqual({ shown: list(6), more: 0 });
  });

  it('shows five of seven or more, the rest behind "more", all once expanded', () => {
    expect(shownGroups(list(7), false)).toEqual({ shown: list(5), more: 2 });
    expect(shownGroups(list(12), false)).toEqual({ shown: list(5), more: 7 });
    expect(shownGroups(list(12), true)).toEqual({ shown: list(12), more: 0 });
  });
});
