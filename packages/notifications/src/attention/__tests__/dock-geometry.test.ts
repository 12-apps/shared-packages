import { describe, expect, it } from 'vitest';

import { EDGE_GAP_PX, keptOnScreen, RESTING_SPAN_PX, spotOfDrop } from '../react/dock-geometry';

const TALL = { width: 400, height: 880 };
const TURNED = { width: 880, height: 400 };
const MARGIN = EDGE_GAP_PX / 2;
const box = (left: number, top: number) => ({ left, top, width: 64, height: 64 });
const spot = (left: number, top: number, screen = TALL) =>
  spotOfDrop(box(left, top), { margin: MARGIN, span: RESTING_SPAN_PX }, screen);

describe('where a drag may take the dock', () => {
  it('leaves a box that fits where it is', () => {
    expect(keptOnScreen(box(100, 200), MARGIN, TALL)).toEqual({ left: 100, top: 200 });
  });

  it('stops it at every edge, a margin in', () => {
    expect(keptOnScreen(box(-50, -50), MARGIN, TALL)).toEqual({ left: 8, top: 8 });
    expect(keptOnScreen(box(999, 999), MARGIN, TALL)).toEqual({ left: 328, top: 808 });
  });

  it('brings a box back inside once the screen is turned', () => {
    expect(keptOnScreen(box(320, 800), MARGIN, TURNED)).toEqual({ left: 320, top: 328 });
  });
});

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
