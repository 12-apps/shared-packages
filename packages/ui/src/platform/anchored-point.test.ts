import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnchorOrigin } from './anchor-placement';
import { standBySide } from './anchor-side';
import { anchoredPoint, type PointAnchoring, type PointRequest } from './anchored-point';

/** The arithmetic of a web panel's point (FUT-9324), in a window of 400 by 600. */
const UNDER: AnchorOrigin = { vertical: 'bottom', horizontal: 'left' };
const OVER: AnchorOrigin = { vertical: 'top', horizontal: 'left' };
const box = (left: number, top: number, width = 40, height = 20) => ({
  getBoundingClientRect: () => ({ left, top, width, height }) as DOMRect,
});
const ASKED: PointRequest = { edge: 8, away: 10, trim: 2 };

beforeEach(() => {
  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 600);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DROPPED = { anchorEl: box(50, 100), anchorOrigin: UNDER, transformOrigin: OVER };
const CASES: [string, PointAnchoring, Partial<PointRequest>, ReturnType<typeof anchoredPoint>][] = [
  ['under its anchor', DROPPED, {}, { position: { top: 130, left: 50 }, transformOrigin: OVER }],
  ['the anchor read by a function', { ...DROPPED, anchorEl: () => box(70, 100) }, {}, { position: { top: 130, left: 70 }, transformOrigin: OVER }],
  ['top left to top left when no corner is given', { anchorEl: box(50, 100) }, {}, { position: { top: 110, left: 50 }, transformOrigin: OVER }],
  [
    'a point in place of an element, which has no size',
    { ...DROPPED, anchorReference: 'anchorPosition', anchorPosition: { left: 30, top: 200 } },
    {},
    { position: { top: 210, left: 30 }, transformOrigin: OVER },
  ],
  [
    'a middle, which has no side to mirror or to be kept to',
    { anchorEl: box(50, 400), anchorOrigin: { vertical: 'center', horizontal: 'center' }, transformOrigin: OVER },
    { flip: true, fit: true },
    { position: { top: 420, left: 70 }, transformOrigin: OVER },
  ],
  [
    'numbers, as they are written',
    { anchorEl: box(50, 400), anchorOrigin: { vertical: 3, horizontal: 5 }, transformOrigin: OVER },
    { flip: true },
    { position: { top: 413, left: 55 }, transformOrigin: OVER },
  ],
  [
    'over an anchor in the lower half, in the room there and its border',
    { ...DROPPED, anchorEl: box(50, 400) },
    { flip: true, fit: true },
    { position: { top: 390, left: 50 }, transformOrigin: UNDER, maxHeight: '384px' },
  ],
  ['the x it is told', DROPPED, { anchorX: () => 90 }, { position: { top: 130, left: 90 }, transformOrigin: OVER }],
  ['its anchor again when told null', DROPPED, { anchorX: () => null }, { position: { top: 130, left: 50 }, transformOrigin: OVER }],
];

describe('anchoredPoint', () => {
  it.each(CASES)('stands %s', (_name, anchoring, asked, answer) => {
    expect(anchoredPoint(anchoring, { ...ASKED, ...asked })).toEqual(answer);
  });

  it('reads the page itself when there is no anchor', () => {
    vi.spyOn(document.body, 'getBoundingClientRect').mockReturnValue(box(5, 7, 390, 590).getBoundingClientRect());
    expect(anchoredPoint({ ...DROPPED, anchorEl: null }, ASKED).position).toEqual({ top: 7 + 590 + 10, left: 5 });
  });
});

describe('standBySide (web)', () => {
  it('mirrors both corners both ways', () => {
    const at = { anchor: { x: 0, y: 300, width: 40, height: 20 }, window: { width: 400, height: 600 }, edgeGap: 8, flip: true };
    expect(standBySide({ ...at, anchorOrigin: UNDER, transformOrigin: OVER })).toMatchObject({ anchorOrigin: OVER, transformOrigin: UNDER });
    expect(standBySide({ ...at, anchorOrigin: OVER, transformOrigin: UNDER })).toMatchObject({ anchorOrigin: UNDER, transformOrigin: OVER });
  });
});
