/** The shade of a mark with no word on it while it is pressed, where the one its role states is lost (FUT-8234). */
import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../color';
import { PRESSED_STEP, pressedMark, stepBetween } from '../pressed-mark';

const MARKS = ['#6366f1', '#ffffff', '#000000', '#f2c94c', '#777777', 'rgb(0, 120, 80)'];
const GROUNDS = ['#ffffff', '#121212', '#dc2626', '#ef5350'];

describe('pressedMark', () => {
  it.each(MARKS)('is a step away from %s, on every ground', (rest) => {
    for (const ground of GROUNDS) expect(getContrastRatio(pressedMark(rest, PRESSED_STEP, [ground]), rest), ground).toBeGreaterThanOrEqual(PRESSED_STEP);
  });

  it('goes away from the ground, where a mark between light and dark has room on both sides', () => {
    expect(getContrastRatio(pressedMark('#777777', PRESSED_STEP, ['#ffffff']), '#ffffff')).toBeGreaterThan(getContrastRatio('#777777', '#ffffff'));
    expect(getContrastRatio(pressedMark('#777777', PRESSED_STEP, ['#000000']), '#000000')).toBeGreaterThan(getContrastRatio('#777777', '#000000'));
  });

  it('is the nearest shade that far: no more than a touch past the step', () => {
    for (const rest of MARKS) expect(stepBetween(rest, pressedMark(rest, PRESSED_STEP, ['#dc2626'])), rest).toBeLessThan(PRESSED_STEP + 0.1);
  });

  it.each(['color(display-p3 0.4 0.4 0.9)', 'var(--brand)', 'transparent'])('leaves %s as it is typed, and reads no step in it', (typed) => {
    expect(pressedMark(typed, PRESSED_STEP, ['#ffffff'])).toBe(typed);
    expect(stepBetween(typed, '#000000')).toBe(1);
  });

  it('reads past a ground it cannot read', () => {
    expect(getContrastRatio(pressedMark('#6366f1', PRESSED_STEP, ['var(--ground)']), '#6366f1')).toBeGreaterThanOrEqual(PRESSED_STEP);
  });
});
