import { describe, expect, it } from 'vitest';

import type { AnchorOrigin } from './anchor-placement';
import { standBySide, type AnchorSide } from './anchor-side';

const UNDER: AnchorOrigin = { vertical: 'bottom', horizontal: 'left' };
const OVER: AnchorOrigin = { vertical: 'top', horizontal: 'left' };
const at = (y: number, more: Partial<AnchorSide> = {}) =>
  standBySide({
    anchor: { x: 10, y, width: 40, height: 20 },
    window: { width: 320, height: 600 },
    anchorOrigin: UNDER,
    transformOrigin: OVER,
    edgeGap: 8,
    offsetY: 10,
    ...more,
  });

describe('standBySide', () => {
  it('stands as the corners say when nothing is asked', () => {
    expect(at(500)).toEqual({ anchorOrigin: UNDER, transformOrigin: OVER, offsetY: 10 });
  });

  it('mirrors the corners and the gap from the middle of the window down', () => {
    expect(at(299, { flip: true }).offsetY).toBe(10);
    expect(at(300, { flip: true })).toEqual({ anchorOrigin: OVER, transformOrigin: UNDER, offsetY: -10 });
  });

  it('answers the room on the side it stands on, its border added', () => {
    expect(at(100, { fit: true }).maxHeight).toBe(600 - 8 - 130);
    expect(at(400, { fit: true, flip: true, border: 2 }).maxHeight).toBe(400 - 10 - 8 + 2);
  });

  it('keeps to the room only from the least one asked', () => {
    expect(at(262, { fit: { from: 300 } }).maxHeight).toBe(300);
    expect(at(263, { fit: { from: 300 } })).not.toHaveProperty('maxHeight');
  });

  it('never answers less than no room', () => {
    expect(at(590, { fit: true }).maxHeight).toBe(0);
  });
});
