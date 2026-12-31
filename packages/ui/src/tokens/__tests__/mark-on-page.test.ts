/**
 * THE QUIET MARK ON THE PAGE: A BREAK'S STRIPES AND A SLIDER'S RAIL (FUT-8238).
 *
 * The palette's mark is calculated to show on every surface, and by night the lightest of them is a lifted paper, so on
 * the page it is louder than it has to be: the hours of a block read under 4.5:1 on its stripes, and a slider's fill
 * under 3:1 against its rail. `markOnPage` is that mark, as quiet on the page as the palette's is on its worst surface.
 */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { breakSx as rulerBreakSx } from '../../components/data-display/DayRuler/DayRuler.styles';
import { SCHEDULE_GRID_METRICS as M } from '../../components/data-display/ScheduleGrid/ScheduleGrid.metrics';
import { breakSx as gridBreakSx } from '../../components/data-display/ScheduleGrid/ScheduleGrid.styles';
import { breakHatch } from '../../components/data-display/ScheduleGrid/schedule-tones';
import { sliderSx } from '../../components/form/Slider/Slider.styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { solveBrandPalette } from '../brand-palette';
import { alpha, getContrastRatio } from '../color';
import { resolveContrast } from '../contrast.core';
import { inkOn, laidOver, worstRatio } from '../hold-contrast';
import { cardSurfaces } from '../ink-for';
import { markOnPage, markUnder } from '../mark-on-page';
import { rem } from '../relative';
import { createUiTheme, type UiTheme } from '../theme';
import { FEW_SEEDS } from './any-seed';

type Mode = 'light' | 'dark';
const BRANDS = FEW_SEEDS.map((primary, at) => ({ primary, secondary: FEW_SEEDS[(at + 1) % FEW_SEEDS.length] ?? primary }));
const solved = (mode: Mode, brand: (typeof BRANDS)[number]): UiTheme => createUiTheme({ mode, brandPalette: solveBrandPalette({ ...brand, mode }) });
const themes = (mode: Mode): UiTheme[] => BRANDS.map((brand) => solved(mode, brand));
/** What the eye gets of a mark on the page. */
const onPage = (theme: UiTheme, mark: string): number => getContrastRatio(inkOn(mark, theme.palette.background.default), theme.palette.background.default);
const typedOf = (theme: UiTheme): string => theme.palette.action.disabled;

describe('markOnPage', () => {
  it('by night is quieter on the page than the mark of the palette', () => {
    for (const theme of themes('dark')) expect(onPage(theme, markOnPage(theme))).toBeLessThan(onPage(theme, typedOf(theme)));
  });

  it('by night still shows on the page as much as the mark of the palette shows on its worst surface', () => {
    for (const theme of themes('dark')) {
      const worst = worstRatio(inkOn(typedOf(theme), theme.palette.background.default), cardSurfaces(theme), 1);
      expect(onPage(theme, markOnPage(theme))).toBeGreaterThanOrEqual(worst);
    }
  });

  it('by night shows on the page at the number the theme declares for what is not text', () => {
    for (const theme of themes('dark')) expect(onPage(theme, markOnPage(theme))).toBeGreaterThanOrEqual(resolveContrast(theme.contrast).nonText);
  });

  it('is as quiet as that allows: one step quieter would show less than the palette does on its worst surface', () => {
    for (const theme of themes('dark')) {
      const worst = worstRatio(inkOn(typedOf(theme), theme.palette.background.default), cardSurfaces(theme), 1);
      expect(onPage(theme, markOnPage(theme)) - worst).toBeLessThan(0.15);
    }
  });

  it('lets the body ink read at 4.5:1 on the stripes of a break, by night', () => {
    for (const theme of themes('dark')) {
      const { text, background } = theme.palette;
      expect(getContrastRatio(text.primary, inkOn(markOnPage(theme), background.default))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('by day is the mark of the palette, whose worst surface is the page', () => {
    for (const theme of themes('light')) expect(markOnPage(theme)).toBe(typedOf(theme));
  });

  it.each(['light', 'dark'] as const)('is the mark of a palette nobody solved, %s: it is under the number already', (mode) => {
    const [ui, mui] = [createUiTheme({ mode }), createTheme({ palette: { mode } })];
    expect(markOnPage(ui)).toBe(ui.palette.action.disabled);
    expect(markOnPage(mui)).toBe(mui.palette.action.disabled);
  });

  it('is the mark of the palette where the page or the mark is not a colour it can read', () => {
    const theme = solved('dark', BRANDS[0]!);
    const withPalette = (palette: Partial<UiTheme['palette']>): UiTheme => ({ ...theme, palette: { ...theme.palette, ...palette } });
    expect(markOnPage(withPalette({ background: { ...theme.palette.background, default: 'var(--page)' } }))).toBe(typedOf(theme));
    expect(markOnPage(withPalette({ action: { ...theme.palette.action, disabled: 'var(--off)' } }))).toBe('var(--off)');
  });
});

describe('markUnder', () => {
  const theme = solved('dark', BRANDS[0]!);
  const page = theme.palette.background.default;
  const railOf = (mark: string): string => laidOver(page, inkOn(mark, page), 0.3);

  it('is the quiet mark under a fill that reads better over it', () => {
    expect(markUnder(theme, '#ffffff', 0.3)).toBe(alpha(markOnPage(theme), 0.3));
    expect(getContrastRatio('#ffffff', railOf(markOnPage(theme)))).toBeGreaterThan(getContrastRatio('#ffffff', railOf(typedOf(theme))));
  });

  it('is the mark of the palette under a fill that reads better over that one', () => {
    expect(markOnPage(theme)).not.toBe(typedOf(theme));
    expect(markUnder(theme, '#000000', 0.3)).toBe(alpha(typedOf(theme), 0.3));
  });

  it('is the mark of the palette under a fill it cannot read', () => {
    expect(markUnder(theme, 'var(--fill)', 0.3)).toBe(alpha(typedOf(theme), 0.3));
  });

  it('by day is the mark of the palette under any fill', () => {
    const day = solved('light', BRANDS[0]!);
    for (const fill of ['#ffffff', '#000000', day.palette.primary.main]) expect(markUnder(day, fill, 0.3)).toBe(alpha(typedOf(day), 0.3));
  });
});

describe('what the web draws with it', () => {
  const web = themes('dark').map((ui) => createTheme(muiThemeOptionsFrom(ui)));

  it('hatches a break of the grid with the quiet mark, which the hours are written on', () => {
    for (const theme of web) {
      const mark = markOnPage(theme);
      expect(mark).not.toBe(theme.palette.action.disabled);
      const { background } = (gridBreakSx({ start: 0.25, end: 0.5 }) as (theme: Theme) => { background: string })(theme);
      expect(background).toBe(breakHatch(theme, rem(theme, M.breakStripe.ink), rem(theme, M.breakStripe.ink + M.breakStripe.gap), mark));
      expect(background).toContain(`${mark} 0, ${mark} `);
    }
  });

  it("leaves the ruler's hatch the palette's mark, which its block's words are read on", () => {
    for (const theme of web) {
      const typed = theme.palette.action.disabled;
      const { background } = (rulerBreakSx({ at: 25, share: 10 }) as (theme: Theme) => { background: string })(theme);
      expect(background).toContain(`${typed} 0, ${typed} `);
      expect(breakHatch(theme, '2px', '6px')).toContain(`${typed} 0, ${typed} 2px`);
    }
  });

  it('paints the rail of a Slider with the mark under its fill', () => {
    for (const theme of web) {
      const rail = sliderSx(theme, {})['& .MuiSlider-rail'] as { color: string };
      expect(rail.color).toBe(markUnder(theme, theme.palette.primary.main, 0.3));
    }
    for (const theme of web) {
      const rail = sliderSx(theme, { customVariant: 'gradient' })['& .MuiSlider-rail'] as { background: string };
      const [edge, middle] = [0.2, 0.3].map((share) => markUnder(theme, theme.palette.primary.main, share));
      expect(rail.background.replace(/\s+/g, ' ')).toBe(`linear-gradient(90deg, ${edge}, ${middle}, ${edge})`);
    }
    const lit = web.filter((theme) => markUnder(theme, theme.palette.primary.main, 0.3) !== alpha(theme.palette.action.disabled, 0.3));
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(web.length);
  });
});
