import { describe, expect, it } from 'vitest';

import { LIGHTNESS_STEP, NEUTRALS, PAGE_BAND } from '../brand-palette.constants';
import { groundOf, typed } from '../brand-palette.ground';
import { GENERATED, MODES, type Pair } from './brand-palette.pairs';

const SETTINGS = MODES.flatMap((mode) => [1.3, 3, 4.5].map((nonText) => ({ mode, nonText })));

/** How far the page, and all that lies on it, moved. */
const moves = (pairs: readonly Pair[], mode: (typeof MODES)[number], nonText: number) =>
  pairs.map(([primary, secondary]) => {
    const { stops } = groundOf(mode, typed(primary), typed(secondary), nonText);
    const today = NEUTRALS[mode];
    const by = (['page', 'paper', 'hover', 'divider'] as const).map((key) => stops[key][0] - today[key][0]);
    return { page: stops.page[0], paper: stops.paper[0], by: [...by, stops.disabledGround - today.disabledGround] };
  });

describe('the ground two fills are given (FUT-9367)', () => {
  it.each(SETTINGS)('$mode at $nonText: moves as one, in whole steps, inside the band', ({ mode, nonText }) => {
    const [least, most] = PAGE_BAND[mode];
    for (const { page, paper, by } of moves(GENERATED, mode, nonText)) {
      expect(page).toBeGreaterThan(least - 1e-6);
      expect(page).toBeLessThan(most + 1e-6);
      expect(paper).toBeLessThanOrEqual(1);
      for (const each of by) expect(each).toBeCloseTo(by[0] ?? NaN, 9);
      expect((by[0] ?? NaN) / LIGHTNESS_STEP).toBeCloseTo(Math.round((by[0] ?? NaN) / LIGHTNESS_STEP), 6);
    }
  });
});
