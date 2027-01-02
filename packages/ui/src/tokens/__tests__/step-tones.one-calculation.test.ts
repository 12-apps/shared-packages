import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { blend, decomposeColor, getContrastRatio } from '../color';
import { inkOver } from '../ink-over';
import { stepDigit, stepDisabledInk, stepFills } from '../step-tones';

import { ANY_SEED } from './any-seed';

/**
 * A STEP'S INK IS THE ONE IT WAS (FUT-8227).
 *
 * The step tones used to lay a translucent ink on its fill by themselves; now the token does. The former calculation is
 * kept here only, and every colour of the list has to get the same answer from both.
 */
const night = createTheme({ palette: { mode: 'dark' } });
const day = createTheme();
const BODY = { light: '#fff', dark: 'rgba(0, 0, 0, 0.87)' };

const formerContrast = (ink: string, fill: string): number =>
  getContrastRatio(blend(fill, ink, decomposeColor(ink).values[3] ?? 1), fill);

const formerInk = (fill: string, lightInk: string): string => {
  const better = (best: string, ink: string): string => (formerContrast(ink, fill) > formerContrast(best, fill) ? ink : best);
  const held = better(inkOver([fill], lightInk, BODY), lightInk);
  return formerContrast(held, fill) >= 4.5 ? held : [BODY.light, BODY.dark].reduce(better, held);
};

/** An opaque ink and two translucent ones, a different trio for each fill. */
const inksFor = (index: number): string[] => {
  const typed = ANY_SEED[(index * 7 + 3) % ANY_SEED.length] ?? '#fff';
  return [typed, `${typed}99`, 'rgba(255, 255, 255, 0.7)'];
};

describe('the step tones ask the token and answer as before', () => {
  it('the ink over any fill, by night', () => {
    const moved = ANY_SEED.flatMap((fill, index) =>
      inksFor(index).filter((ink) => stepDigit(night, fill, ink, { inks: BODY, off: true }) !== formerInk(fill, ink)).map((ink) => `${ink} on ${fill}`),
    );
    expect(moved).toEqual([]);
  });

  it('the ink over any fill, by day', () => {
    const moved = ANY_SEED.flatMap((fill, index) => inksFor(index).filter((ink) => stepDigit(day, fill, ink, { inks: BODY, off: true }) !== ink));
    expect(moved).toEqual([]);
  });

  it('the disabled ink, by night, for any muted pair', () => {
    const fill = stepFills(night).disabled;
    const moved = ANY_SEED.filter((_, index) => {
      const [secondary = '', disabled = ''] = inksFor(index);
      const theme = createTheme({ palette: { mode: 'dark', text: { secondary, disabled } } });
      const former = [disabled, secondary].find((ink) => formerContrast(ink, fill) >= 2.5) ?? formerInk(fill, theme.palette.text.primary);
      return stepDisabledInk(theme, BODY) !== former;
    });
    expect(moved).toEqual([]);
  });
});
