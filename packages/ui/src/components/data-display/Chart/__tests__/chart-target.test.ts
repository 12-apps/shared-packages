import { describe, expect, it } from 'vitest';

import type { CartesianLayout } from '../chart-cartesian';
import { cartesianTarget, tooltipPlace } from '../chart-target.base';

const FRAME = { x0: 40, y0: 20, x1: 296, y1: 320 };
const ROOM = { width: 326, height: 400 };

describe('tooltipPlace, by recharts\' rule', () => {
  it('stands 10 px right of and under the anchor', () => {
    expect(tooltipPlace({ x: 100, y: 50 }, { width: 120, height: 60 }, FRAME, ROOM)).toEqual({ x: 110, y: 60 });
  });

  it('turns to the other side where it would pass the frame', () => {
    expect(tooltipPlace({ x: 200, y: 300 }, { width: 120, height: 60 }, FRAME, ROOM)).toEqual({ x: 70, y: 230 });
  });

  it('stops at the start of the frame when neither side has room', () => {
    expect(tooltipPlace({ x: 150, y: 50 }, { width: 200, height: 60 }, FRAME, ROOM).x).toBe(40);
  });

  it.each([256, 300, 326])('never leaves a chart %i wide, however wide it is', (width) => {
    const room = { width, height: 400 };
    for (let anchor = 0; anchor <= width; anchor += 7) {
      for (const size of [40, 150, 230, width]) {
        const { x } = tooltipPlace({ x: anchor, y: 100 }, { width: size, height: 60 }, { ...FRAME, x1: width - 30 }, room);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + size).toBeLessThanOrEqual(width);
      }
    }
  });

  it('keeps its first line in sight when it is taller than the chart', () => {
    expect(tooltipPlace({ x: 100, y: 50 }, { width: 80, height: 500 }, FRAME, ROOM).y).toBe(0);
  });
});

describe('cartesianTarget', () => {
  const layout = { plot: FRAME, rows: [60, null, 180], band: 40 } as unknown as CartesianLayout;

  it('takes the nearest row that has a place, and stands beside it at the height of the press', () => {
    const target = cartesianTarget(layout, false, () => []);
    expect([0, 119, 121, 400].map((x) => target.rowAt({ x, y: 0 }))).toEqual([0, 0, 2, 2]);
    expect(target.anchorOf(2, { x: 150, y: 99 })).toEqual({ x: 180, y: 99 });
    expect(target.anchorOf(1, { x: 150, y: 99 })).toBeNull();
    expect(target.cursorOf(1)).toBeNull();
  });

  it('marks a row by a line, and a bar chart\'s by its band', () => {
    expect(cartesianTarget(layout, false, () => []).cursorOf(0)).toEqual({ d: 'M60,20V320', filled: false });
    expect(cartesianTarget(layout, true, () => []).cursorOf(0)).toEqual({ d: 'M40,20h40V320h-40Z', filled: true });
  });
});
