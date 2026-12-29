import { describe, expect, it } from 'vitest';

import { brandInkGroundCases, BRANDS, type Drawn } from './brand-ink-grounds.cases';
import { exactSeen } from './measure';
import { buttonVariantStyles, getColorFromTheme as buttonColor } from '../../components/form/Button/Button.styles';
import type { BadgeVariant } from '../../components/data-display/Badge/Badge.base';
import { badgeStyles } from '../../components/data-display/Badge/Badge.styles';
import type { CommandProps } from '../../components/form/Command/Command.types';
import { commandInk, commandPaperStyles, commandRowWash } from '../../components/form/Command/Command.styles';
import type { MenubarProps } from '../../components/form/Menubar/Menubar.types';
import { barStyles } from '../../components/form/Menubar/Menubar.styles';
import { wordsAsTyped } from '../../components/layout/Box/box-colors';
import { buttonRadioSx } from '../../components/form/RadioGroup/RadioGroup.styles';
import { sliderSx } from '../../components/form/Slider/Slider.styles';
import { baseStyles, effectStyles, getColorFromTheme, variantStyles } from '../../components/form/Toggle/Toggle.styles';
import { paginationStyles } from '../../components/navigation/Pagination/Pagination.styles';
import { createTheme, type Theme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { alpha, blend, decomposeColor } from '../color';
import { createUiTheme } from '../theme';

type Rule = Record<string, unknown>;

const COLOUR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\btransparent\b/gi;

/** The colours a rule fills with: the later of `background` and `backgroundColor`, as the cascade has it. */
const fillsOf = (rule: Rule): string[] | undefined => {
  const last = Object.keys(rule).filter((key) => key === 'background' || key === 'backgroundColor').at(-1);
  return last ? (String(rule[last]).match(COLOUR) ?? ['transparent']) : undefined;
};

/** What a rule draws at rest and hovered, an ink or a fill it does not state being its parent's. */
const drawnIn = (what: string, rule: Rule, under?: Drawn): Drawn[] => {
  const own = { what, ink: String(rule.color ?? under?.ink), fills: fillsOf(rule) ?? under?.fills ?? ['transparent'] };
  const hover = rule['&:hover'] as Rule | undefined;
  return hover && 'backgroundColor' in hover ? [own, ...drawnIn(`${what} hover`, hover, own)] : [own];
};

/** Files that are right as they are, by what they read their ink on. */
const reads = (ground: string, files: readonly string[]): Record<string, string> => Object.fromEntries(files.map((file) => [file, ground]));

const on = <T extends string>(names: Record<T, true>): T[] => Object.keys(names) as T[];
const FLAGS = [false, true];

// A `Record` of the type's own names, so a variant added to a component does not compile until it is measured.
const MENUBAR = on<NonNullable<MenubarProps['variant']>>({ default: true, glass: true, gradient: true, elevated: true, minimal: true, bordered: true });
const COMMAND = on<NonNullable<CommandProps['variant']>>({ default: true, glass: true, gradient: true, elevated: true, minimal: true });
const BADGE = on<BadgeVariant>({ default: true, dot: true, count: true, gradient: true, glass: true, outline: true, secondary: true, destructive: true, success: true, warning: true });
/** The chips that write in the colour itself, or in a signal's: no brand's ink is on them. */
const BADGE_WITHOUT = new Set<BadgeVariant>(['dot', 'glass', 'outline', 'secondary', 'destructive', 'success', 'warning']);

/** A horizontal bar's glass as a browser shows it: laid on the header, on the toolbar inside it, and once more by that toolbar's blur of the header (read from pixels). */
const barGlass = (fill: string): string => alpha(fill, 1 - (1 - (decomposeColor(fill).values[3] ?? 1)) ** 3);

const menubar = (theme: Theme): Drawn[] =>
  MENUBAR.flatMap((variant) => BRANDS.flatMap((color) => FLAGS.flatMap((flag) => FLAGS.flatMap((transparent) => {
    const seen = (vertical: boolean): Drawn[] => {
      const rule = barStyles(theme, { variant, color, transparent, vertical, size: 'md', glow: false, pulse: false, glass: flag, gradient: flag, blur: false, elevation: 1 });
      return drawnIn(`Menubar ${variant} ${color} ${flag} ${transparent} ${vertical}`, rule as Rule);
    };
    return variant === 'glass' ? [...seen(true), ...seen(false).map((each) => ({ ...each, fills: each.fills.map(barGlass) }))] : seen(false);
  }))));

const command = (theme: Theme): Drawn[] =>
  COMMAND.flatMap((variant) => BRANDS.flatMap((color) => {
    const paper = commandPaperStyles(theme, { variant, color, glow: false, pulse: false }) as Rule;
    const ink = commandInk(theme, variant, color);
    const [own] = drawnIn(`Command ${variant} ${color}`, { color: theme.palette.text.primary, ...paper });
    return own ? [own, ...(ink ? [{ ...own, what: `${own.what} parts`, ink }] : [])] : [];
  }));

/** The rule of a chosen Toggle as it is spread: a later one replaces it whole, and MUI writes in the page's ink where none is stated. */
const chosenToggle = (theme: Theme, palette: ReturnType<typeof getColorFromTheme>, effects: Parameters<typeof effectStyles>[2]): Rule =>
  ({ ...baseStyles(theme, palette, 'md'), ...variantStyles(theme, 'default', palette), ...effectStyles(theme, palette, effects) })['&.Mui-selected'] as Rule;

const toggle = (theme: Theme): Drawn[] =>
  BRANDS.flatMap((color) => FLAGS.flatMap((gradient) => FLAGS.flatMap((glass) => {
    const palette = getColorFromTheme(theme, color);
    return drawnIn(`Toggle ${color} ${gradient} ${glass}`, { color: theme.palette.text.primary, ...chosenToggle(theme, palette, { gradient, glass }) });
  })));

const others = (theme: Theme): Drawn[] => [
  ...(['default', 'rounded'] as const).flatMap((customVariant) => {
    const item = (paginationStyles({ theme, customVariant }) as Rule)['& .MuiPaginationItem-root'] as Rule;
    return drawnIn(`Pagination ${customVariant}`, item['&.Mui-selected'] as Rule);
  }),
  ...BRANDS.flatMap((customColor) => [
    ...FLAGS.flatMap((glass) => FLAGS.flatMap((gradient) => drawnIn(`Radio button ${customColor} ${glass} ${gradient}`, buttonRadioSx(theme, { selected: true, customColor, glass, gradient }) as Rule).slice(0, 1))),
    ...drawnIn(`Slider bubble ${customColor}`, (sliderSx(theme, { customColor, gradient: true }) as Rule)['& .MuiSlider-valueLabel'] as Rule),
    ...BADGE.filter((variant) => !BADGE_WITHOUT.has(variant)).flatMap((variant) => FLAGS.flatMap((shimmer) => drawnIn(`Badge ${variant} ${customColor} ${shimmer}`, badgeStyles(theme, { variant, color: customColor, shimmer })['& .MuiBadge-badge'] as Rule))),
  ]),
];

brandInkGroundCases(
  'web',
  (ui, fill) => {
    const page = createTheme(muiThemeOptionsFrom(ui));
    const theme = fill ? wordsAsTyped(page, fill) : page;
    // A Command is a dialog: it stands over the page, never on the Box it is opened from.
    return [...menubar(theme), ...(fill ? [] : command(theme)), ...toggle(theme), ...others(theme)];
  },
  ['Badge.styles.ts', 'Badge.variants.ts', 'Command.styles.ts', 'Menubar.ink.ts', 'Menubar.styles.ts', 'Pagination.styles.ts', 'RadioGroup.styles.ts', 'Slider.styles.ts', 'Toggle.styles.ts'],
  {
    ...reads('the signals and the neutral only', ['Alert.metrics.ts', 'Tabs.tsx', 'schedule-tones.base.ts', 'toast-inverse.core.ts']),
    ...reads('its own flat colour, never a brand', ['heat-map-colors.ts', 'Progress.metrics.ts']),
    ...reads("the brand's flat colour", ['Avatar.view.tsx', 'Button.progress.colors.ts', 'Carousel.parts.tsx', 'CategorySelect.styles.ts', 'Tabs.styles.ts']),
    ...reads('the paint under it, calculated in the file', ['AnimatedIcon.base.ts', 'Button.hover.ts', 'Button.styles.ts', 'Button.variants.ts', 'Calendar.band.ts', 'Card.styles.ts', 'Switch.styles.ts']),
    ...reads('nothing: the ink is carried in the palette and no text is written in it', ['InputOTP.styles.ts', 'Textarea.styles.ts']),
    ...reads('both stops, the second one the fill the ink is held on', ['ToggleGroup.chosen.ts', 'ToggleGroup.tsx']),
    ...reads('nothing: a comment names it', ['Chip.styles.tsx']),
  },
);

describe('the screens the review measured (FUT-8028)', () => {
  const dark = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark', palette: { primary: '#d8337b', secondary: '#8d709c' } })));

  // The default pair and a dark brand too: the page's ink is right whatever the brand is.
  const PAGES = (['light', 'dark'] as const).flatMap((mode) =>
    [undefined, { primary: '#d8337b', secondary: '#8d709c' }, { primary: '#1b2a4a', secondary: '#8f1d2c' }].flatMap((palette) => {
      const name = `${mode}, ${palette?.primary ?? 'default'}`;
      const typed = palette && { primary: { main: palette.primary }, secondary: { main: palette.secondary } };
      return [
        [name, createTheme(muiThemeOptionsFrom(createUiTheme({ mode, ...(palette && { palette }) })))] as const,
        [`${name}, a bare MUI theme`, createTheme({ palette: { mode, ...typed } })] as const,
      ];
    }),
  );

  it.each(PAGES)('a glass or a transparent Menubar writes in the ink of the page, %s', (_, theme) => {
    const { text, background } = theme.palette;
    for (const color of BRANDS) {
      const flags = { color, size: 'md', glow: false, pulse: false, glass: false, gradient: false, blur: false, elevation: 1 } as const;
      for (const bar of [barStyles(theme, { ...flags, variant: 'glass', transparent: false }), barStyles(theme, { ...flags, variant: 'default', transparent: true })]) {
        expect(bar.color).toBe(text.primary);
        expect(exactSeen(String(bar.color), background.paper)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(PAGES)('the chosen pill of glass writes in an ink that reads on the mix, %s', (_, theme) => {
    for (const customColor of BRANDS) {
      const pill = buttonRadioSx(theme, { selected: true, customColor, glass: true });
      expect(exactSeen(String(pill.color), blend(theme.palette.background.paper, theme.palette[customColor].main, 0.8))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a gradient Toggle states its ink, and keeps the brand as typed in its middle stop', () => {
    const palette = getColorFromTheme(dark, 'secondary');
    expect(palette.main).toBe('#8d709c');
    const chosen = chosenToggle(dark, palette, { gradient: true });
    for (const stop of fillsOf(chosen) ?? []) expect(exactSeen(String(chosen.color), stop)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['default', 'rounded'])('the chosen page takes the ink of a Button on a bare MUI theme, %s', (customVariant) => {
    const bare = createTheme({ palette: { primary: { main: '#6366f1' } } });
    const item = (paginationStyles({ theme: bare, customVariant }) as Rule)['& .MuiPaginationItem-root'] as Rule;
    const chosen = item['&.Mui-selected'] as Rule;
    const button = buttonVariantStyles(bare, 'solid', buttonColor(bare, 'primary'), 'primary') as Rule;
    expect(chosen.backgroundColor).toBe('#6366f1');
    expect(chosen.color).toBe(button.color);
    expect(exactSeen(String(chosen.color), '#6366f1')).toBeGreaterThanOrEqual(4.5);
  });

  it('a wash of a Command row adds to what the ink on the gradient reads', () => {
    const ink = commandInk(dark, 'gradient', 'secondary') ?? '';
    const row = commandRowWash(dark, ink)['&.Mui-selected'] as Rule;
    const [r = '', g = '', b = ''] = String(row.backgroundColor).match(/[\d.]+/g) ?? [];
    expect(exactSeen(ink, `rgb(${r}, ${g}, ${b})`)).toBe(21);
  });
});
