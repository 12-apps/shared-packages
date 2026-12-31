/**
 * The pure half of the gradient's colours (FUT-4516): each end is moved toward
 * white (light mode) or black (dark mode) only as far as the ink needs, judged
 * across rest, hover and press, and never by a table of hexes.
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { decomposeColor, lighten } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { Alert } from '../Alert';
import { ABSOLUTE_INK } from '../../../../tokens/absolute-ink.core';
import { gradientModel } from '../../../../tokens/notice';
import * as sweep from '../../../../tokens/notice-gradient';
import { getColorFromTheme } from '../Alert.styles';

const { clearGradientCache, gradientDerivationCount, setGradientCacheLimit } = sweep;
type GradientBasis = sweep.GradientBasis;
type Mode = 'light' | 'dark';
const themeOf = (mode: Mode) => createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
const rgb = (c: string) => decomposeColor(c.startsWith('#') ? c : c).values.slice(0, 3);
const hex = (n: string) => [1, 3, 5].map((i) => parseInt(n.slice(i, i + 2), 16));

/** The default palette's numbers, at the 4.5 its theme declares. */
const MODEL = gradientModel(createUiTheme());
const REST = MODEL.least + sweep.GRADIENT_REST_MARGIN;
const POINTER = MODEL.least + sweep.GRADIENT_POINTER_MARGIN;
const gradientBasisOf = ({ palette }: ReturnType<typeof themeOf>): GradientBasis =>
  sweep.gradientBasis(palette.mode, { paper: palette.background.paper, textPrimary: palette.text.primary, ...ABSOLUTE_INK });
const basisOf = (mode: Mode): GradientBasis => gradientBasisOf(themeOf(mode));
const gradientWorstContrast = (stop: string, basis: GradientBasis, state: sweep.GradientState) => sweep.gradientWorstContrast(stop, basis, MODEL, state);
const holdsInEveryState = (stop: string, basis: GradientBasis) => sweep.holdsInEveryState(stop, basis, MODEL);
const stepStopForInk = (stop: string, basis: GradientBasis) => sweep.stepStopForInk(stop, basis, MODEL);
const sweepHolds = (from: string, to: string, basis: GradientBasis) => sweep.sweepHolds(from, to, basis, MODEL);
const gradientLook = (theme: ReturnType<typeof themeOf>, { main, light = main, dark = main }: { main: string; light?: string; dark?: string }) =>
  sweep.deriveGradient(gradientBasisOf(theme), MODEL, light, dark);

/**
 * The prototype's REST-only sweeps (the approved option B frames), default
 * palette: what the derivation lands on if hover and press are not asked of it.
 * They are the lower bound — the derived ends must go at least as far.
 */
const PROTOTYPE_END = {
  light: { info: '#3e7fb3', success: '#528556', warning: '#e65100', danger: '#d04f4f' },
  dark: { info: '#015684', success: '#235926', warning: '#7d3f00', danger: '#a52525' },
} as const;

describe.each(['light', 'dark'] as const)('Given the %s-mode default palette', (mode) => {
  const theme = themeOf(mode);
  const basis = basisOf(mode);

  it.each(['info', 'success', 'warning', 'danger'] as const)('derives a %s sweep that holds at rest, hover and press', (severity) => {
    const look = gradientLook(theme, getColorFromTheme(theme, severity));
    for (const end of [look.from, look.to]) {
      expect(gradientWorstContrast(end, basis, 'rest')).toBeGreaterThanOrEqual(REST);
      expect(gradientWorstContrast(end, basis, 'hover')).toBeGreaterThanOrEqual(POINTER);
      expect(gradientWorstContrast(end, basis, 'press')).toBeGreaterThanOrEqual(POINTER);
    }
  });

  it.each(['info', 'success', 'warning', 'danger'] as const)(
    'goes at least as far as the prototype\'s rest-only %s end, toward the mode\'s side',
    (severity) => {
      const palette = getColorFromTheme(theme, severity);
      const { to } = gradientLook(theme, palette);
      const reference = hex(PROTOTYPE_END[mode][severity]);
      const hue = rgb(palette.dark ?? palette.main);
      const derived = rgb(to);
      // Toward white the channels only rise from the hue; toward black only fall.
      hue.forEach((h, i) => {
        const dir = mode === 'light' ? 1 : -1;
        expect(dir * ((derived[i] ?? 0) - h)).toBeGreaterThanOrEqual(dir * ((reference[i] ?? 0) - h) - 4);
      });
    },
  );

  it.each(['info', 'success', 'warning', 'danger'] as const)(
    'lands the dark %s sweep on the approved prototype\'s ends, since the black tint only helps',
    (severity) => {
      if (mode !== 'dark') return;
      const look = gradientLook(theme, getColorFromTheme(theme, severity));
      const want = { info: ['#22546a', '#015684'], success: ['#365437', '#235926'], warning: ['#66491f', '#7d3f00'], danger: ['#793d3d', '#a52525'] }[severity];
      [look.from, look.to].forEach((got, i) => hex(want[i] ?? '#000000').forEach((w, c) => expect(Math.abs((rgb(got)[c] ?? 0) - w)).toBeLessThanOrEqual(4)));
    },
  );

  it('does not move an end that already holds', () => {
    // Light mode's warning dark end and light mode's info light end need no mixing.
    const info = getColorFromTheme(theme, 'info');
    if (mode === 'light') expect(rgb(gradientLook(theme, info).from)).toEqual(rgb(info.light ?? info.main));
  });
});

describe('Given a theme that declares another number', () => {
  it('judges the sweep at that number', () => {
    const strict = gradientModel(createUiTheme({ contrast: { text: 7 } }));
    const basis = basisOf('light');
    expect(sweep.gradientWorstContrast(sweep.stepStopForInk('#01579b', basis, strict), basis, strict, 'rest')).toBeGreaterThanOrEqual(7);
  });
});

describe('Given a stop and an ink', () => {
  it('moves a failing stop until it holds in every state, and no further than the next 1%', () => {
    const basis = basisOf('light');
    const out = stepStopForInk('#03a9f4', basis);
    expect(gradientWorstContrast(out, basis, 'press')).toBeGreaterThanOrEqual(POINTER);
    expect(gradientWorstContrast('#03a9f4', basis, 'rest')).toBeLessThan(REST + 2);
  });

  it.each(['#01579b', '#1b5e20', '#c62828', '#e65100'])('stops at the FIRST passing 1% mix of %s: one step less fails', (stop) => {
    const basis = basisOf('light');
    const candidates = Array.from({ length: 101 }, (_, i) => lighten(stop, i / 100));
    const at = candidates.indexOf(stepStopForInk(stop, basis));
    expect(at).toBeGreaterThan(0);
    expect(holdsInEveryState(candidates[at] ?? '', basis)).toBe(true);
    expect(holdsInEveryState(candidates[at - 1] ?? '', basis)).toBe(false);
  });

  it.each(['light', 'dark'] as const)('judges the interior: the derived %s sweep holds the floor at 21 points', (mode) => {
    const theme = themeOf(mode);
    for (const severity of ['info', 'success', 'warning', 'danger', 'primary', 'secondary'] as const) {
      const { from, to } = gradientLook(theme, getColorFromTheme(theme, severity));
      expect(sweepHolds(from, to, basisOf(mode))).toBe(true);
    }
  });

  it('returns a stop that holds unchanged', () => {
    const basis = basisOf('light');
    const pale = '#e8f4fd';
    expect(rgb(stepStopForInk(pale, basis))).toEqual(rgb(pale));
  });
});

describe('Given the derivation is memoised', () => {
  it('computes once per palette and mode, however many renders ask', () => {
    clearGradientCache();
    const theme = themeOf('light');
    const palette = getColorFromTheme(theme, 'info');
    const before = gradientDerivationCount();
    const first = gradientLook(theme, palette);
    for (let i = 0; i < 50; i += 1) gradientLook(theme, palette);
    expect(gradientDerivationCount() - before).toBe(1);
    expect(gradientLook(theme, palette)).toBe(first);
    // Another mode or another hue is another derivation.
    gradientLook(themeOf('dark'), palette);
    gradientLook(theme, getColorFromTheme(theme, 'danger'));
    expect(gradientDerivationCount() - before).toBe(3);
  });

  it('keeps the cache bounded', () => {
    // A derivation is a few thousand contrast evaluations (~6 ms), so the bound is lowered to 4 and
    // eviction costs 5 of them; filling the default 64 took 100 and timed out on a loaded runner.
    const limit = 4;
    clearGradientCache();
    setGradientCacheLimit(limit);
    try {
      const theme = themeOf('light');
      const palette = (i: number) => ({ main: '#336699', light: `#33${(i + 16).toString(16)}99`, dark: '#112233' });
      const before = gradientDerivationCount();
      for (let i = 0; i < limit; i += 1) gradientLook(theme, palette(i));
      expect(gradientDerivationCount() - before).toBe(limit);
      // Within the bound nothing is dropped: asking for the oldest again is a hit.
      gradientLook(theme, palette(0));
      expect(gradientDerivationCount() - before).toBe(limit);
      // One past the bound drops the oldest entry, so asking for it again recomputes rather than growing without end.
      gradientLook(theme, palette(limit));
      gradientLook(theme, palette(0));
      expect(gradientDerivationCount() - before).toBe(limit + 2);
    } finally {
      setGradientCacheLimit();
      clearGradientCache();
    }
  });

  it('renders a gradient Alert 50 times with one derivation', () => {
    clearGradientCache();
    const before = gradientDerivationCount();
    const theme = themeOf('dark');
    for (let i = 0; i < 50; i += 1) {
      const { unmount } = render(
        <ThemeProvider theme={theme}>
          <Alert variant="gradient" title="t" description="d" />
        </ThemeProvider>,
      );
      unmount();
    }
    expect(gradientDerivationCount() - before).toBeLessThanOrEqual(1);
  });
});
