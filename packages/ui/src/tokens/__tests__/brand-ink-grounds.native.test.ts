import { describe, expect, it } from 'vitest';

import { brandInkGroundCases, BRANDS, type Drawn } from './brand-ink-grounds.cases';
import { exactSeen } from './measure';
import type { BadgeVariant } from '../../components/data-display/Badge/Badge.base';
import { badgeBoxStyle, badgeTextStyle } from '../../components/data-display/Badge/Badge.look.native';
import type { CommandBaseProps } from '../../components/form/Command/Command.base';
import { inksFor, paperStyle } from '../../components/form/Command/Command.look.native';
import { barLook } from '../../components/form/Menubar/Menubar.look.native';
import type { MenubarProps } from '../../components/form/Menubar/Menubar.types.native';
import { wordsAsTyped } from '../../components/layout/Box/box-colors';
import { bubbleStyle, bubbleTextStyle, sliderLook } from '../../components/form/Slider/Slider.look.native';
import { checkedInk, switchPalette, trackStyle } from '../../components/form/Switch/Switch.look.native';
import { geometryOf } from '../../components/form/Switch/Switch.metrics';
import { togglePaint } from '../../components/form/Toggle/Toggle.look.native';
import { itemInk, itemStyle } from '../../components/navigation/Pagination/Pagination.look.native';
import { createUiTheme, type UiTheme } from '../theme';

/** Files that are right as they are, by what they read their ink on. */
const reads = (ground: string, files: readonly string[]): Record<string, string> => Object.fromEntries(files.map((file) => [file, ground]));

const on = <T extends string>(names: Record<T, true>): T[] => Object.keys(names) as T[];
const FLAGS = [false, true];

// A `Record` of the type's own names, so a variant added to a component does not compile until it is measured.
const MENUBAR = on<NonNullable<MenubarProps['variant']>>({ default: true, glass: true, gradient: true, elevated: true, minimal: true, bordered: true });
const COMMAND = on<NonNullable<CommandBaseProps['variant']>>({ default: true, glass: true, gradient: true, elevated: true, minimal: true });
const BADGE = on<BadgeVariant>({ default: true, dot: true, count: true, gradient: true, glass: true, outline: true, secondary: true, destructive: true, success: true, warning: true });
/** The chips that write in the colour itself, or in a signal's: no brand's ink is on them. */
const BADGE_WITHOUT = new Set<BadgeVariant>(['dot', 'glass', 'outline', 'secondary', 'destructive', 'success', 'warning']);

const drawn = (what: string, ink: unknown, ...fills: unknown[]): Drawn => ({ what, ink: String(ink), fills: fills.map(String) });

const menubar = (theme: UiTheme): Drawn[] =>
  MENUBAR.flatMap((variant) => BRANDS.flatMap((color) => FLAGS.flatMap((flag) => FLAGS.map((transparent) => {
    const { bar, ink } = barLook(theme, { variant, color, transparent, glass: flag, gradient: flag } as MenubarProps);
    return drawn(`Menubar ${variant} ${color} ${flag} ${transparent}`, ink, bar.backgroundColor);
  }))));

const command = (theme: UiTheme, color: (typeof BRANDS)[number]): Drawn[] =>
  COMMAND.flatMap((variant) => {
    const inks = inksFor(theme, { variant, color });
    const { backgroundColor } = paperStyle(theme, { variant, color });
    return (['text', 'quiet'] as const).map((part) => drawn(`Command ${variant} ${color} ${part}`, inks[part], backgroundColor));
  });

const slider = (theme: UiTheme, color: (typeof BRANDS)[number], gradient: boolean, glass: boolean): Drawn => {
  const look = sliderLook(theme, { color, gradient, glass, size: 'md' } as Parameters<typeof sliderLook>[1]);
  const { backgroundColor, opacity } = bubbleStyle(look, { width: 200, thumb: 100 }, 32);
  return { ...drawn(`Slider bubble ${color} ${gradient} ${glass}`, bubbleTextStyle(look).color, backgroundColor), opacity: Number(opacity ?? 1) };
};

const ON_ITEM = { selected: true, disabled: false, pressed: false } as Parameters<typeof itemInk>[2];

brandInkGroundCases(
  'native',
  (page, fill) => [fill ? wordsAsTyped(page, fill) : page].flatMap((theme) => [
    ...menubar(theme),
    ...BRANDS.flatMap((color) => [
      // A Command is a dialog: it stands over the page, never on the Box it is opened from.
      ...(fill ? [] : command(theme, color)),
      ...FLAGS.flatMap((glass) => FLAGS.map((gradient) => slider(theme, color, gradient, glass))),
      ...[{}, { glass: true }, { gradient: true }].map((paint) => {
        const palette = switchPalette(theme, color);
        const track = trackStyle(theme, paint, palette, geometryOf('md'), 'default', { checked: true, disabled: false });
        return drawn(`Switch ${color} ${JSON.stringify(paint)}`, checkedInk(theme, paint, palette), track.backgroundColor);
      }),
      ...(['default', 'outline'] as const).map((variant) => {
        const { frame, ink } = togglePaint(theme, { variant, color, selected: true, disabled: false });
        return drawn(`Toggle ${variant} ${color}`, ink, frame.backgroundColor);
      }),
      ...BADGE.filter((variant) => !BADGE_WITHOUT.has(variant)).map((variant) =>
        drawn(`Badge ${variant} ${color}`, badgeTextStyle(theme, variant, 'md', color).color, badgeBoxStyle(theme, { variant, color, size: 'md', glow: false }).backgroundColor)),
    ]),
    ...(['default', 'rounded'] as const).map((variant) => drawn(`Pagination ${variant}`, itemInk(theme, variant, ON_ITEM), itemStyle(theme, { variant, size: 'md', color: 'primary' }, ON_ITEM).backgroundColor)),
  ]),
  ['Badge.look.native.ts', 'Command.look.native.ts', 'Menubar.look.native.ts', 'Pagination.look.native.ts', 'Slider.look.native.ts', 'Switch.look.native.ts', 'Toggle.look.native.ts'],
  {
    ...reads('its own flat colour, never a brand', ['Carousel.paint.native.ts', 'InteractiveTooltip.look.native.ts', 'TimingDiagram.views.native.tsx', 'Tooltip.look.native.ts']),
    ...reads("the brand's flat colour", ['Avatar.look.native.ts', 'Card.look.native.ts', 'Chip.look.native.ts', 'EmptyState.native.tsx', 'Tabs.paint.native.ts']),
    ...reads('the paint under it, calculated in the file', ['Button.native.tsx', 'ScrollToTopButton.native.tsx']),
  },
);

describe('a Menubar with no brand under it (FUT-8028)', () => {
  const PAGES = (['light', 'dark'] as const).flatMap((mode) =>
    [undefined, { primary: '#d8337b', secondary: '#8d709c' }, { primary: '#1b2a4a', secondary: '#8f1d2c' }].map((palette) => [mode, palette?.primary ?? 'default', palette] as const),
  );

  it.each(PAGES)('writes in the ink of the page, %s, %s', (mode, _, palette) => {
    const theme = createUiTheme({ mode, ...(palette && { palette }) });
    for (const color of BRANDS) {
      for (const bar of [{ variant: 'glass' }, { variant: 'default', transparent: true }] as const) {
        const { ink } = barLook(theme, { ...bar, color } as MenubarProps);
        expect(ink).toBe(theme.palette.text.primary);
        expect(exactSeen(ink, theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
