/**
 * The overview frame's pure half (FUT-8361): the open place and its path, a
 * figure summed at any depth, the group that starts open, and the notices
 * grouped by unit in order of urgency, with "more" from seven units on.
 */
import { describe, expect, it } from 'vitest';

import { findNode, buildTree } from '../network/screen/model';
import {
  firstOpen,
  noticeGroups,
  openPlace,
  shownGroups,
  sumUnder,
  unitsUnder,
} from '../network/overview/model';
import { PLACES, URGENCY, VALUES, notice, place } from './network-overview-fixtures';

const node = (id: string) => {
  const found = findNode(buildTree(PLACES), id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe('openPlace', () => {
  it('opens the top with no place asked, as the root', () => {
    const open = openPlace(PLACES);
    expect(open?.node.place.id).toBe('net');
    expect(open?.root).toBe(true);
    expect(open?.path.map((each) => each.place.id)).toEqual(['net']);
  });

  it('opens a group at any depth with the path from the top down to it', () => {
    const open = openPlace(PLACES, 'north-a');
    expect(open?.root).toBe(false);
    expect(open?.path.map((each) => each.place.id)).toEqual(['net', 'north', 'north-a']);
  });

  it('falls back to the top for a unit or an id not in the places', () => {
    expect(openPlace(PLACES, 'u1')?.node.place.id).toBe('net');
    expect(openPlace(PLACES, 'gone')?.node.place.id).toBe('net');
  });

  it('has nothing to open with no network or group', () => {
    expect(openPlace([])).toBeUndefined();
    expect(openPlace([place('u9', null, 'unit', 'Lone')])).toBeUndefined();
  });
});

describe('sumUnder', () => {
  it('sums a figure over every unit under a place, at any depth', () => {
    expect(sumUnder(node('net'), VALUES, 'sales')).toEqual({ total: 180, units: 4, given: true });
    expect(sumUnder(node('north'), VALUES, 'sales')).toEqual({ total: 150, units: 2, given: true });
    expect(sumUnder(node('north-a'), VALUES, 'waiting')).toEqual({ total: 2, units: 1, given: true });
    expect(sumUnder(node('net'), VALUES, 'up')).toEqual({ total: 2, units: 4, given: true });
  });

  it('counts a unit with no number as 0 and says when none was given', () => {
    expect(sumUnder(node('u4'), VALUES, 'sales')).toEqual({ total: 0, units: 1, given: false });
    expect(sumUnder(node('hollow'), VALUES, 'sales')).toEqual({ total: 0, units: 0, given: false });
    expect(sumUnder(node('u1'), { u1: { sales: Number.NaN } }, 'sales')).toEqual({ total: 0, units: 1, given: false });
  });

  it('lists the units under a place in the tree order', () => {
    expect(unitsUnder(node('net'))).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(unitsUnder(node('u3'))).toEqual(['u3']);
  });
});

describe('firstOpen', () => {
  it('opens only the first group directly under the open place', () => {
    expect([...firstOpen(node('net'))]).toEqual(['north']);
    expect([...firstOpen(node('north'))]).toEqual(['north-a']);
  });

  it('opens nothing where there is no group', () => {
    expect(firstOpen(node('south')).size).toBe(0);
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
    const groups = noticeGroups(node('net'), notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u1', 'u4', 'u2', 'u3']);
    expect(groups[0]?.notices.map((each) => each.id)).toEqual(['n3', 'n1']);
  });

  it('keeps only the units under the open place, and drops notices on other places', () => {
    const notices = [notice('n1', 'u1', 'late'), notice('n2', 'u3', 'late'), notice('n3', 'north', 'late'), notice('n4', 'gone', 'late')];
    const groups = noticeGroups(node('north'), notices, URGENCY);
    expect(groups.map((group) => group.unit.id)).toEqual(['u1']);
  });

  it('puts a kind the host did not rank last, ties in the order given', () => {
    const notices = [notice('n1', 'u2', 'odd'), notice('n2', 'u2', 'other'), notice('n3', 'u1', 'out')];
    const groups = noticeGroups(node('net'), notices, URGENCY);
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
