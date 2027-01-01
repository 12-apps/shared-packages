/**
 * THE QUIET MARK ON THE PAGE: A BREAK'S STRIPES AND A SLIDER'S RAIL (FUT-8238).
 *
 * The palette's mark is calculated to show on every surface, and by night the lightest of them is a lifted paper, so on
 * the page it is louder than it has to be: the hours of a block read under 4.5:1 on its stripes, and a slider's fill
 * under 3:1 against its rail. `markOnPage` is that mark taken back toward the page, as far as the page and the plain paper still show it.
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
import { MARK_MARGIN, NEUTRALS } from '../brand-palette.constants';
import { cap, rgbToOklch, solve } from '../brand-palette.math';
import { alpha, exactLuminance, getContrastRatio, hslToRgb, ratioOf, rgbValues } from '../color';
import { resolveContrast } from '../contrast.core';
import { inkOn, laidOver } from '../hold-contrast';
import { plainSurfaces } from '../ink-for';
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
/** A theme nobody solved by night, with the page, the paper and the mark a host typed. */
const typedByHand = (page: string, paper: string, mark: string): UiTheme => {
  const theme = createUiTheme({ mode: 'dark' });
  const { action, background } = theme.palette;
  return { ...theme, palette: { ...theme.palette, action: { ...action, disabled: mark }, background: { ...background, default: page, paper } } };
};
const SEE_THROUGH = ['rgba(255, 255, 255, 0.3)', 'rgba(255, 255, 255, 0.38)', 'rgba(255, 255, 255, 0.5)', 'hsla(210, 20%, 90%, 0.5)'];
const HSL_THEMES: [page: string, paper: string, mark: string][] = [
  ['hsl(0, 0%, 7%)', 'hsl(0, 0%, 12%)', 'hsl(0, 0%, 50%)'],
  ['hsl(220, 30%, 8%)', 'hsl(220, 25%, 13%)', 'hsl(200, 20%, 55%)'],
];
const ROLES = ['secondary', 'success', 'warning', 'info', 'danger', 'neutral'];
const typedOf = (theme: UiTheme): string => theme.palette.action.disabled;
/** How a mark shows on the worst of the page and the plain paper, measured as the palette measures the mark it holds. */
const onPlain = (theme: UiTheme, mark: string): number => Math.min(...plainSurfaces(theme).map((ground) => contrast(inkOn(mark, theme.palette.background.default), ground)));
/** The ratio of two colours on their luminance as it is, which is how the palette measures a mark. */
const contrast = (ink: string, ground: string): number => ratioOf(exactLuminance(rgbValues(ink)), exactLuminance(rgbValues(ground)));
/** The number the palette holds its mark at. */
const floorOf = (theme: UiTheme): number => resolveContrast(theme.contrast).nonText + MARK_MARGIN;

/** The mark as the palette walked to it while the page and the plain paper were all it was held on: the first tone of its walk that shows there. */
const walkedOnPlain = (theme: UiTheme, { primary }: (typeof BRANDS)[number]): string => {
  const [stops, typed] = [NEUTRALS.dark, rgbToOklch(primary)];
  return solve(stops.disabledFrom, cap(stops.text[1], typed), typed.H, 1, floorOf(theme), plainSurfaces(theme));
};
/** How the body ink reads on a stripe of a mark. */
const hoursOn = (theme: UiTheme, mark: string): number => getContrastRatio(theme.palette.text.primary, inkOn(mark, theme.palette.background.default));

describe('what the quiet mark promises, in every dark theme', () => {
  it('shows on the page and on the plain paper at the number of the palette or above, and never more than the mark of the palette', () => {
    for (const theme of themes('dark')) {
      const [quiet, typed] = [markOnPage(theme), typedOf(theme)].map((mark) => inkOn(mark, theme.palette.background.default));
      for (const ground of plainSurfaces(theme)) {
        expect(contrast(quiet!, ground)).toBeGreaterThanOrEqual(floorOf(theme));
        expect(getContrastRatio(quiet!, ground)).toBeGreaterThanOrEqual(resolveContrast(theme.contrast).nonText);
        expect(contrast(quiet!, ground)).toBeLessThanOrEqual(contrast(typed!, ground));
      }
    }
  });

  it('lets the hours read no lower on its stripes than on the mark the palette walked to on the plain surfaces alone', () => {
    for (const brand of BRANDS) {
      const theme = solved('dark', brand);
      const walked = walkedOnPlain(theme, brand);
      expect(onPlain(theme, walked)).toBeGreaterThanOrEqual(floorOf(theme));
      expect(onPage(theme, walked)).toBeLessThan(onPage(theme, typedOf(theme)));
      expect(hoursOn(theme, markOnPage(theme))).toBeGreaterThanOrEqual(hoursOn(theme, walked));
    }
  });
});

describe('markOnPage', () => {
  it('by night is quieter on the page than the mark of the palette', () => {
    for (const theme of themes('dark')) expect(onPage(theme, markOnPage(theme))).toBeLessThan(onPage(theme, typedOf(theme)));
  });

  it('by night still shows on the page and the plain paper at the number for what is not text and the margin of the palette', () => {
    for (const theme of themes('dark')) expect(onPlain(theme, markOnPage(theme))).toBeGreaterThanOrEqual(floorOf(theme));
  });

  it('is as quiet as that allows: it stands within four hundredths of that number, a level of a channel', () => {
    for (const theme of themes('dark')) expect(onPlain(theme, markOnPage(theme)) - floorOf(theme)).toBeLessThan(0.04);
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

  it.each(['light', 'dark'] as const)('is the mark of a palette nobody solved, %s: it is see-through', (mode) => {
    const [ui, mui] = [createUiTheme({ mode }), createTheme({ palette: { mode } })];
    expect(markOnPage(ui)).toBe(ui.palette.action.disabled);
    expect(markOnPage(mui)).toBe(mui.palette.action.disabled);
  });

  it.each(SEE_THROUGH)('is a see-through mark as it was typed: %s', (mark) => {
    expect(markOnPage(typedByHand('#121212', '#1e1e1e', mark))).toBe(mark);
  });

  it('is an opaque mark as it was typed where it is under the number already', () => {
    const theme = typedByHand('#121212', '#1e1e1e', '#444444');
    expect(onPlain(theme, '#444444')).toBeLessThan(floorOf(theme));
    expect(markOnPage(theme)).toBe('#444444');
  });

  it('takes an opaque mark nobody solved back too, where it is over the number', () => {
    const theme = typedByHand('#121212', '#1e1e1e', '#808080');
    expect(onPage(theme, markOnPage(theme))).toBeLessThan(onPage(theme, '#808080'));
    expect(onPlain(theme, markOnPage(theme))).toBeGreaterThanOrEqual(floorOf(theme));
  });

  it.each(HSL_THEMES)('reads an hsl() as the same colour in rgb(): %s %s %s', (...typed) => {
    const [hsl, rgb] = [typedByHand(...typed), typedByHand(...(typed.map(hslToRgb) as typeof typed))];
    expect(markOnPage(rgb)).not.toBe(typedOf(rgb));
    expect(markOnPage(hsl)).toBe(markOnPage(rgb));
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
      const { background } = (gridBreakSx({ start: 0.25, end: 0.5 }, 'plan') as (theme: Theme) => { background: string })(theme);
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
    const lit = [...web].filter((theme) => markUnder(theme, theme.palette.primary.main, 0.3) !== alpha(theme.palette.action.disabled, 0.3));
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(web.length);
  });

  const railOf = (theme: Theme, customColor: string, customVariant = ''): { color: string; background: string } =>
    sliderSx(theme, { customColor, customVariant })['& .MuiSlider-rail'] as { color: string; background: string };
  const fillOf = (theme: Theme, customColor: string): string => sliderSx(theme, { customColor }).color as string;
  const stops = (theme: Theme, fill: string): string => {
    const [edge, middle] = [0.2, 0.3].map((share) => markUnder(theme, fill, share));
    return `linear-gradient(90deg, ${edge}, ${middle}, ${edge})`;
  };

  it('paints the rail of a Slider of another role with the mark under the fill of that role, its gradient too', () => {
    const drawn = [...web].flatMap((theme) => [...ROLES].map((role) => ({ theme, role, fill: fillOf(theme, role) })));
    for (const { theme, role, fill } of drawn) {
      expect(railOf(theme, role).color).toBe(markUnder(theme, fill, 0.3));
      expect(railOf(theme, role, 'gradient').background.replace(/\s+/g, ' ')).toBe(stops(theme, fill));
    }
    const apart = drawn.filter(({ theme, fill }) => stops(theme, fill) !== stops(theme, theme.palette.primary.main));
    expect(apart.length).toBeGreaterThan(0);
  });

  const byHand = (...typed: Parameters<typeof typedByHand>): Theme => createTheme(muiThemeOptionsFrom(typedByHand(...typed)));
  /** The hatch of a break, wherever it is drawn: across the band, or in the strips it keeps to where the words do not read on it. */
  const hatchOf = (theme: Theme): string => {
    const band = (gridBreakSx({ start: 0.25, end: 0.5 }, 'plan') as (theme: Theme) => { background?: string; '&::before'?: { background: string } })(theme);
    return band.background ?? band['&::before']?.background ?? '';
  };

  it.each(SEE_THROUGH)('draws a see-through mark as it was typed, on a rail and on the stripes: %s', (mark) => {
    const theme = byHand('#121212', '#1e1e1e', mark);
    expect(theme.palette.action.disabled).toBe(mark);
    for (const role of ['primary', ...ROLES]) {
      expect(railOf(theme, role).color).toBe(alpha(mark, 0.3));
      expect(railOf(theme, role, 'gradient').background.replace(/\s+/g, ' ')).toBe(`linear-gradient(90deg, ${alpha(mark, 0.2)}, ${alpha(mark, 0.3)}, ${alpha(mark, 0.2)})`);
    }
    expect(hatchOf(theme)).toContain(`${mark} 0, ${mark} `);
  });

  it.each(HSL_THEMES)('hatches a break the same in hsl() and in rgb(): %s %s %s', (...typed) => {
    const [hsl, rgb] = [byHand(...typed), byHand(...(typed.map(hslToRgb) as typeof typed))];
    const mark = markOnPage(rgb);
    expect(mark).not.toBe(rgb.palette.action.disabled);
    for (const theme of [hsl, rgb]) expect(hatchOf(theme)).toContain(`${mark} 0, ${mark} `);
  });
});
