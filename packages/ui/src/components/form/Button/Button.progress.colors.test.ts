import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import {
  BUTTON_PROGRESS_MIN_CONTRAST,
  BUTTON_PROGRESS_MIN_SEPARATION,
  buttonProgressColors,
  drawnInk,
  labelContrast,
  progressPaint,
  withContrast,
} from './Button.progress.colors';

/** The label sits on the track AND on the fill: both must read at AA. */
function contrasts(main: string, ink: string): { track: number; fill: number } {
  const { track, fill } = buttonProgressColors(main, ink);
  return { track: getContrastRatio(ink, track), fill: getContrastRatio(ink, fill) };
}

describe('Button progress colours keep the label readable (4.5:1)', () => {
  it('on the default theme primary', () => {
    const { main, contrastText } = createTheme().palette.primary;
    const ratio = contrasts(main, contrastText);
    expect(ratio.track).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(ratio.fill).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
  });

  it("on this package's own default theme primary", () => {
    const { main, contrastText } = createUiTheme().palette.primary;
    const ratio = contrasts(main, contrastText);
    expect(ratio.track).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(ratio.fill).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
  });

  it('on a light brand primary, whose ink is dark', () => {
    const { main, contrastText } = createTheme({ palette: { primary: { main: '#ffd54f' } } }).palette.primary;
    const ratio = contrasts(main, contrastText);
    expect(ratio.track).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(ratio.fill).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
  });

  it('on a mid brand colour with light ink, which needs shading', () => {
    const ratio = contrasts('#e57373', '#fff');
    expect(ratio.track).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(ratio.fill).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
  });

  it('keeps the fill apart from the track, so the bar is visible', () => {
    const { main, contrastText } = createTheme().palette.primary;
    const { track, fill } = buttonProgressColors(main, contrastText);
    expect(fill).not.toBe(track);
    expect(getContrastRatio(track, fill)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_SEPARATION);
  });
});

describe('Button progress colours at a stricter number', () => {
  const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'error'] as const;
  const painted = (['light', 'dark'] as const).flatMap((mode) => ROLES.map((role) => ({ mode, role, ...createTheme(muiThemeOptionsFrom(createUiTheme({ mode }))).palette[role] })));

  // The label moved both shades to 7, and the bar was lost: the info one's fill read 1.11 on its track by night, 1.73 before.
  it.each(painted)('keep the label at 7 and the bar as plain as before, $role $mode', ({ main, contrastText }) => {
    const [plain, strict] = [buttonProgressColors(main, contrastText), buttonProgressColors(main, contrastText, 7)];
    expect(labelContrast(contrastText, strict.track)).toBeGreaterThanOrEqual(7);
    expect(labelContrast(contrastText, strict.fill)).toBeGreaterThanOrEqual(7);
    expect(getContrastRatio(strict.track, strict.fill)).toBeGreaterThanOrEqual(getContrastRatio(plain.track, plain.fill) - 0.01);
  });
});

describe('the bar of a brand', () => {
  /** A mid blue, a pale yellow, black, white and a deep blue, whose shade away from the ink is too near to show. */
  const TYPED = ['#6366F1', '#ffe45c', '#000000', '#ffffff', '#00003a'];
  const cases = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => TYPED.map((primary) => ({ mode, text, primary }))));

  it.each(cases)('$primary stays as typed, and its done part shows and reads, $mode at $text', ({ mode, text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode, palette: { primary } }), contrast: { text } }));
    const { track, fill, ink, stood } = progressPaint(theme, 'primary', theme.palette.primary);
    expect([track, stood]).toEqual([primary, primary]);
    expect(getContrastRatio(track, fill)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_SEPARATION);
    expect(labelContrast(ink, fill)).toBeGreaterThanOrEqual(Math.min(text, labelContrast(ink, track)));
  });
});

describe('a label no shade of the button can carry', () => {
  it.each([['#808080', '#ffffff'], ['#bdbdbd', '#000000']])('under %s goes to the far end, the best there is', (ink, end) => {
    const shade = withContrast('#1976d2', ink, 21);
    expect(getContrastRatio(shade, end)).toBe(1);
  });
});

/** Black, near-black, white, near-white, a pale yellow, and the MUI default. */
const MAINS = ['#000', '#111', '#1a1a2e', '#fff', '#f5f5f5', '#ffeb3b', createTheme().palette.primary.main];

/** `#rgb`, `#rrggbb`, `rgb(...)` or `rgba(...)` as [r, g, b, a] — parsed here, not by the code under test. */
function channels(color: string): [number, number, number, number] {
  if (color.startsWith('#')) {
    const hex = color.length === 4 ? [...color.slice(1)].map((c) => c + c).join('') : color.slice(1);
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as [number, number, number, number];
  }
  const parts = (color.match(/[\d.]+/g) ?? []).map(Number);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
}

/**
 * The label as the eye sees it, blended BY HAND: each channel is
 * `surface × (1 − a) + ink × a`, rounded — independent of the module's own
 * `drawnInk`, so the test cannot agree with a bug in it.
 */
function drawn(ink: string, surface: string): string {
  const [ir, ig, ib, a] = channels(ink);
  const [sr, sg, sb] = channels(surface);
  const mix = (s: number, i: number) => Math.round(s * (1 - a) + i * a);
  return `rgb(${mix(sr, ir)}, ${mix(sg, ig)}, ${mix(sb, ib)})`;
}

describe('the label as drawn', () => {
  it('flattens MUI dark ink over white and black to the known greys', () => {
    expect(drawn('rgba(0, 0, 0, 0.87)', '#fff')).toBe('rgb(33, 33, 33)');
    expect(drawnInk('rgba(0, 0, 0, 0.87)', '#fff')).toBe('rgb(33, 33, 33)');
    expect(drawnInk('rgba(0, 0, 0, 0.87)', '#ffeb3b')).toBe(drawn('rgba(0, 0, 0, 0.87)', '#ffeb3b'));
    expect(drawnInk('#fff', '#000')).toBe('rgb(255, 255, 255)');
  });
});

describe('Button progress colours for ANY brand, extremes included', () => {
  it.each(MAINS)('%s: label on track and on fill ≥ 4.5, fill apart from track ≥ 1.3', (main) => {
    const ink = createTheme({ palette: { primary: { main } } }).palette.primary.contrastText;
    const { track, fill } = buttonProgressColors(main, ink);
    expect(getContrastRatio(ink, track)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(getContrastRatio(track, fill)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_SEPARATION);
  });

  it.each(MAINS)('%s: the label AS DRAWN (alpha-blended) reads ≥ 4.5 on the track and on the fill', (main) => {
    const ink = createTheme({ palette: { primary: { main } } }).palette.primary.contrastText;
    const { track, fill } = buttonProgressColors(main, ink);
    expect(getContrastRatio(drawn(ink, track), track)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
    expect(getContrastRatio(drawn(ink, fill), fill)).toBeGreaterThanOrEqual(BUTTON_PROGRESS_MIN_CONTRAST);
  });
});

