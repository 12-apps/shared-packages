import { describe, expect, it } from 'vitest';

import { EDGE_GAP_PX, RESTING_SPAN_PX, spotOfDrop } from '../react/dock-geometry';

const TALL = { width: 400, height: 880 };
const MARGIN = EDGE_GAP_PX / 2;
const box = (left: number, top: number) => ({ left, top, width: 64, height: 64 });
const spot = (left: number, top: number, screen = TALL) =>
  spotOfDrop(box(left, top), { margin: MARGIN, span: RESTING_SPAN_PX }, screen);

describe('the spot a drop is remembered as', () => {
  it('is the nearer side, by the centre of the box', () => {
    expect(spot(167, 200).side).toBe('left');
    expect(spot(168, 200).side).toBe('right');
  });

  it('is a share of the height, from the top of the screen to its foot', () => {
    expect([spot(0, 8).y, spot(0, 408).y, spot(0, 808).y]).toEqual([0, 0.5, 1]);
  });

  it('stays a share on a screen shorter than the dock', () => {
    expect(spot(0, 300, { width: 400, height: 60 }).y).toBe(1);
    expect(spot(0, 0, { width: 400, height: 60 }).y).toBe(0);
  });
});
