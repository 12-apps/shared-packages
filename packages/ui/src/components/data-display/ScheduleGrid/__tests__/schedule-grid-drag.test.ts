import { describe, expect, it, vi } from 'vitest';

import { firstDays, LIVE_WEEK } from './gone.fixture';
import { copyDrag, createDrag, dragOver, finishDrag, moveDrag, standsOn, type GridDrag } from '../schedule-grid-drag';

/** Every drag taken on the second day or the third, carried back to the first. */
const BACKWARDS: [what: string, origin: number, drag: GridDrag][] = [
  ['create', 2, dragOver(createDrag('ana', 2), { rowId: 'ana', day: 0 })],
  ['copy', 1, dragOver(copyDrag('s1', 'ana', 1, ''), { rowId: 'ana', day: 0 })],
  ['move', 1, dragOver(moveDrag('s1', 'ana', 1), { rowId: 'bia', day: 0 })],
];

describe('a grid drag carried back from a day the week may lose', () => {
  it.each(BACKWARDS)('is gone for a %s with the day it was taken on, and stands while that is there', (_mode, origin, drag) => {
    const stands = (days: number): boolean => standsOn({ groups: LIVE_WEEK.groups, ...firstDays(days) }, drag);
    expect(stands(origin)).toBe(false);
    expect(stands(origin + 1)).toBe(true);
  });

  it.each(BACKWARDS)('asks nothing of the week and tells nobody when a %s let go is gone, and is still no click', (_mode, _origin, drag) => {
    const cell = vi.fn(() => ({ blocks: [] }));
    const on = { onCreate: vi.fn(), onCopy: vi.fn(), onMove: vi.fn() };
    const can = { create: true, copy: true, move: true };
    expect(finishDrag(drag, { can, cell, stands: () => false, ...on })).toBe(true);
    for (const asked of [cell, ...Object.values(on)]) expect(asked).not.toHaveBeenCalled();
  });
});
