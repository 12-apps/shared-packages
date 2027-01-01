/** What tells a state (how far a progress got, a spinner, the glyph of an error), at the ratio the theme declares on the ground around it (FUT-8236). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend } from '../../../../tokens/color';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { paintedBy } from '../../../../tokens/page-around';
import { createUiTheme } from '../../../../tokens/theme';
import { EmptyState } from '../../EmptyState/EmptyState';
import { ERROR_ICON_BOX_OPACITY, errorDisc } from '../../ErrorState/ErrorState.metrics';
import { LoadingState } from '../../LoadingState/LoadingState';
import { Progress } from '../Progress';
import { progressPalette, SEGMENT_GLOW } from '../Progress.metrics';
import { progressPaint } from '../Progress.paint';
import { getColorFromTheme } from '../Progress.styles';
import { timedFillStyles } from '../Progress.timed.styles';

const COLORS = ['primary', 'secondary', 'neutral', 'success', 'warning', 'info', 'danger'] as const;
const FILLS = [undefined, '#6366f1', '#1b2a4a', '#fdf3d8'];
const LEVELS = [
  { text: 4.5, nonText: 3 },
  { text: 7, nonText: 4.5 },
];
/** A middle tone, or a tint beside its ground, can leave no colour that makes the ratio: then it is the best there is. */
const reachable = (grounds: string[], min: number): number => Math.min(min, Math.max(...['#ffffff', '#000000'].map((ink) => worstRatio(ink, grounds, min))));
const cases = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.map((contrast) => {
    const ui = createUiTheme({ mode, contrast });
    return [`${mode} at ${contrast.text}`, { ui, mui: createTheme(muiThemeOptionsFrom(ui)), ...contrast }] as const;
  }),
);

/** Every colour of a dial with the ink its label starts from, as each renderer names them. */
const DIALS = COLORS.flatMap((color) => [
  { from: 'mui', color } as const,
  { from: 'ui', color } as const,
]);

describe.each(cases)('the parts that tell a state, %s', (_name, { ui, mui, text, nonText }) => {
  const page = [mui.palette.background.default, mui.palette.background.paper];

  it('draws how far a progress got over its ground and beside its own track', () => {
    for (const fill of FILLS) {
      const [web, native] = fill ? [paintedBy(mui, { own: [fill] }), paintedBy(ui, { own: [fill] })] : [mui, ui];
      for (const color of COLORS) {
        for (const paint of [progressPaint(web, getColorFromTheme(mui, color)), progressPaint(native, progressPalette(ui, color))]) {
          const grounds = fill ? [fill] : page;
          const under = [...grounds, ...paintedOver([paint.track], grounds)];
          const held = reachable(under, nonText);
          for (const mark of [paint.fill, paint.glass.fill, ...(paint.run.match(/(?:#|rgb)[^%]*?(?= \d+%)/g) ?? [])])
            expect(worstRatio(mark, under, nonText), `${color} on ${fill ?? 'the page'}: ${mark}`).toBeGreaterThanOrEqual(held);
        }
      }
    }
  });

  it('writes the words in a dial to read on its arc too, and never lower on the page for it', () => {
    for (const { from, color } of DIALS) {
      const [theme, role] = from === 'mui' ? [mui, getColorFromTheme(mui, color)] : [ui, progressPalette(ui, color)];
      const ink = theme.palette.text.secondary;
      const paint = progressPaint(theme, role);
      const reads = (word: string, grounds: string[]): number => worstRatio(word, grounds, text);
      const word = paint.word(ink, '100%');
      expect(paint.word(ink, '75%'), 'a label clear of the arc').toBe(ink);
      expect(reads(word, page), word).toBeGreaterThanOrEqual(text);
      if (reachable([...page, paint.fill], text) === text) expect(reads(word, [paint.fill]), `${word} on ${paint.fill}`).toBeGreaterThanOrEqual(text);
      else expect(reads(word, [paint.fill])).toBeGreaterThanOrEqual(reads(ink, [paint.fill]));
    }
  });

  it('draws the glyph of an error on its disc, as the two show at their opacity', () => {
    for (const role of [mui.palette.error, mui.palette.warning, ui.palette.danger, ui.palette.warning]) {
      const disc = errorDisc(ui, role, ui.palette.text.primary);
      for (const under of page) {
        const show = (color: string): string => blend(under, color, ERROR_ICON_BOX_OPACITY);
        expect(worstRatio(show(disc.glyph), [show(disc.ground)], nonText), disc.glyph).toBeGreaterThanOrEqual(nonText);
      }
    }
  });

  it.each(FILLS.slice(1))('draws a spinner and writes a help link inside a Box filled with %s', (fill = '') => {
    render(
      <ThemeProvider theme={paintedBy(mui, { own: [fill] })}>
        <LoadingState message="m" dataTestId="l" />
        <EmptyState title="t" helpLink={{ label: 'help', href: '#h' }} dataTestId="e" />
      </ThemeProvider>,
    );
    expect(worstRatio(getComputedStyle(screen.getByTestId('l-spinner')).color, [fill], nonText)).toBeGreaterThanOrEqual(nonText);
    expect(worstRatio(getComputedStyle(screen.getByText('help')).color, [fill], text)).toBeGreaterThanOrEqual(reachable([fill], text));
  });
});

describe('the label a dial draws', () => {
  it('is in the ink its own arc leaves it, for a full dial reaches under it', () => {
    const ui = createUiTheme({ mode: 'light' });
    const mui = createTheme(muiThemeOptionsFrom(ui));
    render(<ThemeProvider theme={mui}><Progress variant="circular" color="warning" value={100} showLabel dataTestId="d" /></ThemeProvider>);
    const { fill } = progressPaint(mui, mui.palette.warning);
    expect(worstRatio(getComputedStyle(screen.getByTestId('d-label')).color, [fill], 4.5)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('what a progress draws only in one state', () => {
  const mui = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));

  it('lights each filled step of a segmented bar in its own colour, and no other step', () => {
    render(<ThemeProvider theme={mui}><Progress variant="segmented" segments={2} value={50} glow dataTestId="s" /></ThemeProvider>);
    const [lit = '', unlit] = [0, 1].map((step) => getComputedStyle(screen.getByTestId(`s-segment-${step}`)).boxShadow);
    expect(lit).toContain(progressPaint(mui, mui.palette.primary).glow(SEGMENT_GLOW.alpha));
    expect(unlit).toBe('');
  });

  it.each(FILLS.slice(1))('keeps a paused bar in sight inside a Box filled with %s', (fill = '') => {
    const styles = timedFillStyles(paintedBy(mui, { own: [fill] }), { fillMs: 4000, paused: true });
    const bar = styles['& .MuiLinearProgress-bar'] as { background: string };
    expect(worstRatio(bar.background, [fill], 3)).toBeGreaterThanOrEqual(3);
  });
});

describe('a progress inside a filled Box, for a brand the page cannot show', () => {
  it('fills with the brand as typed where that reads on the fill and on its own track', () => {
    const ui = createUiTheme({ mode: 'light', palette: { primary: { main: '#FFD400' } } });
    expect(progressPaint(paintedBy(ui, { own: ['#1b2a4a'] }), ui.palette.primary).fill).toBe('#FFD400');
  });
});
