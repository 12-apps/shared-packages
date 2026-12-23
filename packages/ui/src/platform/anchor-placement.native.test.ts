import { describe, expect, it } from 'vitest';

import { placeByAnchor, type AnchorPlacement } from './anchor-placement';

/** A 40x20 anchor in the middle of a 320x600 window, a 100x50 panel, a 16 gap. */
const input: AnchorPlacement = {
  anchor: { x: 140, y: 300, width: 40, height: 20 },
  panel: { width: 100, height: 50 },
  window: { width: 320, height: 600 },
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  edgeGap: 16,
};
/** The panel's top-left corner, whichever edges it is held by. */
const at = (change: Partial<AnchorPlacement> = {}): { x: number; y: number } => {
  const asked = { ...input, ...change };
  const { x, y } = placeByAnchor(asked);
  return { x: x.at - (x.byEnd ? asked.panel.width : 0), y: y.at - (y.byEnd ? asked.panel.height : 0) };
};

describe('placeByAnchor', () => {
  it.each([
    ['bottom left to top left', 'bottom', 'left', 'top', 'left', 140, 320],
    ['bottom right to top right', 'bottom', 'right', 'top', 'right', 80, 320],
    ['top left to bottom left', 'top', 'left', 'bottom', 'left', 140, 250],
    ['top right to bottom right', 'top', 'right', 'bottom', 'right', 80, 250],
    ['top right to top left, beside it', 'top', 'right', 'top', 'left', 180, 300],
  ] as const)('puts the panel corner on the anchor corner: %s', (_name, ay, ax, py, px, x, y) => {
    expect(
      at({
        anchorOrigin: { vertical: ay, horizontal: ax },
        transformOrigin: { vertical: py, horizontal: px },
      }),
    ).toEqual({ x, y });
  });

  it('adds the offset', () => {
    expect(at({ offsetY: 8 }).y).toBe(328);
    expect(at({ offsetY: -8 }).y).toBe(312);
  });

  describe('kept in the window', () => {
    it('stops a gap short of each side', () => {
      expect(at({ anchor: { x: 300, y: 300, width: 20, height: 20 } }).x).toBe(320 - 100 - 16);
      expect(at({ anchor: { x: 0, y: 300, width: 20, height: 20 } }).x).toBe(16);
      expect(at({ anchor: { x: 140, y: 580, width: 40, height: 20 } }).y).toBe(600 - 50 - 16);
      expect(at({ anchor: { x: 140, y: -200, width: 40, height: 20 } }).y).toBe(16);
    });

    it('keeps the start in reach when the panel is longer than the window', () => {
      expect(at({ panel: { width: 500, height: 900 } })).toEqual({ x: 16, y: 16 });
    });
  });

  describe('flip', () => {
    const low = { x: 140, y: 560, width: 40, height: 20 };

    it('is off unless asked for', () => {
      expect(at({ anchor: low }).y).toBe(600 - 50 - 16);
    });

    it('goes above an anchor with no room under it, with its offset mirrored', () => {
      expect(at({ anchor: low, flip: { vertical: true } }).y).toBe(560 - 50);
      expect(at({ anchor: low, flip: { vertical: true }, offsetY: 8 }).y).toBe(560 - 50 - 8);
    });

    it('goes under an anchor with no room above it', () => {
      const above = { vertical: 'top', horizontal: 'left' } as const;
      const fromBottom = { vertical: 'bottom', horizontal: 'left' } as const;
      expect(
        at({
          anchor: { x: 140, y: 20, width: 40, height: 20 },
          anchorOrigin: above,
          transformOrigin: fromBottom,
          flip: { vertical: true },
        }).y,
      ).toBe(40);
    });

    it('goes to the other side of an anchor at the right edge', () => {
      const beside = { vertical: 'top', horizontal: 'right' } as const;
      const fromLeft = { vertical: 'top', horizontal: 'left' } as const;
      const edge = { x: 260, y: 300, width: 40, height: 20 };
      const place = { anchor: edge, anchorOrigin: beside, transformOrigin: fromLeft };
      expect(at({ ...place, flip: { horizontal: true } }).x).toBe(160);
      expect(at({ ...place, flip: { vertical: true } }).x).toBe(320 - 100 - 16);
    });

    it('stays when it fits, and when the other side has less room', () => {
      expect(at({ flip: { vertical: true, horizontal: true } })).toEqual({ x: 140, y: 320 });
      const tall = { width: 100, height: 400 };
      expect(at({ anchor: { x: 140, y: 250, width: 40, height: 20 }, panel: tall, flip: { vertical: true } }).y).toBe(
        600 - 400 - 16,
      );
    });
  });

  describe('the edge it is held by', () => {
    const above = { vertical: 'top', horizontal: 'right' } as const;
    const fromBottom = { vertical: 'bottom', horizontal: 'right' } as const;

    it('is the one its origin puts on the anchor', () => {
      expect(placeByAnchor(input)).toEqual({ x: { at: 140, byEnd: false }, y: { at: 320, byEnd: false } });
      expect(placeByAnchor({ ...input, anchorOrigin: above, transformOrigin: fromBottom })).toEqual({
        x: { at: 180, byEnd: true },
        y: { at: 300, byEnd: true },
      });
    });

    it('is the other one after a flip', () => {
      const low = { ...input, anchor: { x: 140, y: 560, width: 40, height: 20 }, flip: { vertical: true } };
      expect(placeByAnchor(low).y).toEqual({ at: 560, byEnd: true });
    });
  });
});
