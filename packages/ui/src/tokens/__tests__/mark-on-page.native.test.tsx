/** The quiet mark on a device: a break's stripes in the grid and a slider's rail read the function the web reads, and the ruler's stripes stay the palette's (FUT-8238). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { DayRuler } from '../../components/data-display/DayRuler/DayRuler.native';
import { DAY_RULER_LABELS } from '../../components/data-display/DayRuler/DayRuler.labels';
import { at, draw } from '../../components/data-display/ScheduleGrid/__tests__/native-grid.native';
import { Slider } from '../../components/form/Slider/Slider.native';
import { UiProvider } from '../../provider/UiProvider.native';
import { solveBrandPalette } from '../brand-palette';
import { alpha, hslToRgb } from '../color';
import { markOnPage, markUnder } from '../mark-on-page';
import { createUiTheme, type UiTheme } from '../theme';
import { FEW_SEEDS } from './any-seed';

afterEach(cleanup);

const night = (primary: string, secondary: string): UiTheme => createUiTheme({ mode: 'dark', brandPalette: solveBrandPalette({ primary, secondary, mode: 'dark' }) });
const THEMES = FEW_SEEDS.map((primary, index) => night(primary, FEW_SEEDS[(index + 1) % FEW_SEEDS.length] ?? primary));
/** A theme nobody solved by night, with the page, the paper and the mark a host typed. */
const typedByHand = (page: string, paper: string, mark: string): UiTheme => {
  const theme = createUiTheme({ mode: 'dark' });
  const { action, background } = theme.palette;
  return { ...theme, palette: { ...theme.palette, action: { ...action, disabled: mark }, background: { ...background, default: page, paper } } };
};
const ROLES = ['secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
type Role = (typeof ROLES)[number] | 'primary';
const railOf = (theme: UiTheme, color: Role): HTMLElement => {
  cleanup();
  render(<UiProvider theme={theme}><Slider dataTestId="s" value={40} color={color} /></UiProvider>);
  return screen.getByTestId('s-track').previousElementSibling as HTMLElement;
};
/** A grid with one block and its break. */
const drawBreak = (theme: UiTheme): void => {
  draw({ groups: [{ rows: [{ id: 'ana', label: 'Ana Lima' }] }], cell: (_row, day) => ({ blocks: day === 0 ? [{ id: 'b', label: '08:00–14:00', tone: 'plan', breakSpan: { start: 0.25, end: 0.5 } }] : [] }) }, theme);
};
/** The two colours a hatch is drawn in, the stripe first. */
const stripesOf = (band: HTMLElement): (string | null)[] => [...band.querySelectorAll('pattern rect')].map((rect) => rect.getAttribute('fill'));

describe('the quiet mark, on a device', () => {
  it('hatches a break of the week grid with it', () => {
    for (const theme of THEMES) {
      drawBreak(theme);
      expect(markOnPage(theme)).not.toBe(theme.palette.action.disabled);
      expect(stripesOf(at('break-b'))).toEqual([markOnPage(theme), theme.palette.background.default]);
      cleanup();
    }
  });

  it("leaves the day ruler's hatch the palette's mark", () => {
    for (const theme of THEMES) {
      render(
        <UiProvider theme={theme}>
          <DayRuler
            rows={[{ id: 'ana', label: 'Ana Lima', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', breakSpan: { start: 10, end: 11 } }] }]}
            labels={DAY_RULER_LABELS['pt-BR']}
            aria-label="Escala do dia"
            dataTestId="dr"
          />
        </UiProvider>,
      );
      expect(stripesOf(screen.getByTestId('dr-break-p1'))).toEqual([theme.palette.action.disabled, theme.palette.background.default]);
      cleanup();
    }
  });

  it('paints the rail of a Slider with the mark under its fill', () => {
    const rails = [...THEMES].map((theme) => {
      render(<UiProvider theme={theme}><Slider dataTestId="s" value={40} /></UiProvider>);
      const rail = screen.getByTestId('s-track').previousElementSibling as HTMLElement;
      expect(rail).toHaveStyle({ backgroundColor: markUnder(theme, theme.palette.primary.main, 0.3) });
      cleanup();
      return markUnder(theme, theme.palette.primary.main, 0.3) === alpha(theme.palette.action.disabled, 0.3);
    });
    expect(new Set(rails).size).toBe(2);
  });

  it('paints the rail of a Slider of another role with the mark under the fill of that role', () => {
    const rails = [...THEMES].flatMap((theme) => [...ROLES].map((role) => ({ theme, role, mark: markUnder(theme, theme.palette[role].main, 0.3) })));
    const apart = rails.filter(({ theme, mark }) => mark !== markUnder(theme, theme.palette.primary.main, 0.3));
    expect(apart.length).toBeGreaterThan(0);
    for (const { theme, role, mark } of apart) expect(railOf(theme, role)).toHaveStyle({ backgroundColor: mark });
  });

  it.each([0.3, 0.38, 0.5])('draws a white mark at %s as it was typed, on a rail and on the stripes', (share) => {
    const mark = `rgba(255, 255, 255, ${share})`;
    const theme = typedByHand('#121212', '#1e1e1e', mark);
    for (const role of ['primary', ...ROLES] as const) expect(railOf(theme, role)).toHaveStyle({ backgroundColor: alpha(mark, 0.3) });
    cleanup();
    drawBreak(theme);
    expect(stripesOf(at('break-b'))[0]).toBe(mark);
  });

  it('hatches a break with an opaque mark as it was typed where it is under the number already', () => {
    drawBreak(typedByHand('#121212', '#1e1e1e', '#444444'));
    expect(stripesOf(at('break-b'))[0]).toBe('#444444');
  });

  it('hatches a break the same in hsl() and in rgb()', () => {
    const typed = ['hsl(220, 30%, 8%)', 'hsl(220, 25%, 13%)', 'hsl(200, 20%, 55%)'] as const;
    const [page, paper, mark] = typed.map(hslToRgb) as [string, string, string];
    const rgb = typedByHand(page, paper, mark);
    expect(markOnPage(rgb)).not.toBe(mark);
    drawBreak(typedByHand(...typed));
    expect(stripesOf(at('break-b'))[0]).toBe(markOnPage(rgb));
  });
});
