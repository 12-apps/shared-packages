import { describe, expect, it } from 'vitest';

import { TOUCH_DRAG_WIDE, touchDrags } from './touch-drag';

describe('touchDrags', () => {
  it('is off unless the host asks, however wide the window', () => {
    expect([undefined, false as const].map((rule) => touchDrags(rule, 4000))).toEqual([false, false]);
  });

  it('starts at 600 for a wide window only', () => {
    expect([599, 600].map((width) => touchDrags('wide', width))).toEqual([false, true]);
    expect(TOUCH_DRAG_WIDE).toBe(600);
  });

  it('is on at every width when always', () => {
    expect(touchDrags('always', 320)).toBe(true);
  });
});
