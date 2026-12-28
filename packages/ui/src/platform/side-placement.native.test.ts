import { describe, expect, it } from 'vitest';

import { placeOnSide, type SidePlacement } from './side-placement';

/** A 40x20 anchor in the middle of a 400x600 window, a 100x50 panel 8 off it, 16 from the edges. */
const input: SidePlacement = {
  anchor: { x: 180, y: 290, width: 40, height: 20 },
  panel: { width: 100, height: 50 },
  window: { width: 400, height: 600 },
  side: 'bottom',
  gap: 8,
  edgeGap: 16,
};

/** The panel's top-left corner, whichever edges it is held by, with the rest of the answer. */
const at = (change: Partial<SidePlacement> = {}) => {
  const asked = { ...input, ...change };
  const { x, y, ...rest } = placeOnSide(asked);
  return {
    x: x.at - (x.byEnd ? asked.panel.width : 0),
    y: y.at - (y.byEnd ? asked.panel.height : 0),
    ...rest,
  };
};
const anchor = (x: number, y: number) => ({ x, y, width: 40, height: 20 });

describe('placeOnSide', () => {
  it.each([
    ['top', 150, 232, 50],
    ['bottom', 150, 318, 50],
    ['left', 72, 275, 25],
    ['right', 228, 275, 25],
  ] as const)('stands %s of the anchor, centred on it and off it by the gap', (side, x, y, pointsAt) => {
    expect(at({ side })).toEqual({ side, x, y, pointsAt, clear: true });
  });

  it('holds the edge on the anchor, so a panel that grows does not cover it', () => {
    expect(placeOnSide({ ...input, side: 'top' }).y).toEqual({ at: 282, byEnd: true });
    expect(placeOnSide({ ...input, side: 'left' }).x).toEqual({ at: 172, byEnd: true });
  });

  it.each([
    ['top', 'start', 180, 232, 20],
    ['top', 'end', 120, 232, 80],
    ['bottom', 'start', 180, 318, 20],
    ['bottom', 'end', 120, 318, 80],
    ['left', 'start', 72, 290, 10],
    ['left', 'end', 72, 260, 40],
    ['right', 'start', 228, 290, 10],
    ['right', 'end', 228, 260, 40],
  ] as const)('stands %s of the anchor in line with its %s, and points at its middle', (side, align, x, y, pointsAt) => {
    expect(at({ side, align })).toEqual({ side, x, y, pointsAt, clear: true });
  });

  it('holds the edge that is in line, so a panel that grows stays in line', () => {
    expect(placeOnSide({ ...input, align: 'start' }).x).toEqual({ at: 180, byEnd: false });
    expect(placeOnSide({ ...input, align: 'end' }).x).toEqual({ at: 220, byEnd: true });
    expect(placeOnSide({ ...input, side: 'right', align: 'end' }).y).toEqual({ at: 310, byEnd: true });
  });

  it('leaves the line rather than the window, and still points at the anchor', () => {
    expect(at({ align: 'start', anchor: anchor(340, 290) })).toMatchObject({ x: 284, pointsAt: 76 });
    expect(at({ align: 'end', anchor: anchor(20, 290) })).toMatchObject({ x: 16, pointsAt: 24 });
  });

  it.each([
    ['top', 'bottom', anchor(180, 40)],
    ['bottom', 'top', anchor(180, 560)],
    ['left', 'right', anchor(60, 290)],
    ['right', 'left', anchor(300, 290)],
  ] as const)('goes from %s to %s where only that has room', (side, other, where) => {
    expect(at({ side, anchor: where })).toMatchObject({ side: other, clear: true });
  });

  it.each(['left', 'right'] as const)('goes under the anchor when neither side of it has room (%s)', (side) => {
    expect(at({ side, window: { width: 320, height: 600 }, panel: { width: 288, height: 50 } })).toMatchObject({
      side: 'bottom',
      clear: true,
    });
  });

  it('stays the edge gap away from the window at either end, and still points at the anchor', () => {
    expect(at({ anchor: anchor(0, 290) })).toMatchObject({ x: 16, pointsAt: 4 });
    expect(at({ anchor: anchor(360, 290) })).toMatchObject({ x: 284, pointsAt: 96 });
  });

  it.each([
    ['above', anchor(180, 400), 'top', 16],
    ['below', anchor(180, 100), 'bottom', 84],
  ] as const)('covers the anchor from the roomier side when none fits (%s), and says so', (_name, where, side, y) => {
    expect(at({ panel: { width: 100, height: 500 }, anchor: where })).toMatchObject({ side, y, clear: false });
  });
});
