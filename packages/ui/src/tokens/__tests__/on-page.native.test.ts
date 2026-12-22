/**
 * NO BRAND TEXT ON THE PAGE READS LOWER THAN BEFORE THE THEME DECLARED ITS
 * CONTRAST (FUT-8028), native; `on-page.test.ts` is the web's half.
 *
 * `before` is the theme as this package built it then: the four shades MUI
 * derives from the seed, under the default ratios.
 */
import { describe, it } from 'vitest';

import { badgeBoxStyle, badgeTextStyle } from '../../components/data-display/Badge/Badge.look.native';
import { chipPaint } from '../../components/data-display/Chip/Chip.look.native';
import { buttonPalette } from '../../components/form/Button/Button.metrics';
import { paintFor } from '../../components/form/Button/Button.native.paint';
import { labelTextStyle } from '../../components/form/Switch/Switch.look.native';
import { tabsPaint } from '../../components/navigation/Tabs/Tabs.paint.native';
import type { UiTheme } from '../theme';
import { MODES, notLower, ROLES, SEEDS, themes, type Read } from './on-page';

const colour = (style: unknown): string => String((style as { color: string }).color);
const ground = (style: unknown): string => String((style as { backgroundColor?: string }).backgroundColor ?? 'transparent');

const chip = (theme: UiTheme, variant: 'outlined' | 'soft', selected: boolean): Read[] =>
  ROLES.flatMap((role) => {
    const { label, container, pressed } = chipPaint(theme, variant, role, selected);
    return [container, pressed].map((state) => ({ ink: colour(label), over: ground(state) }));
  });

const tabs = (theme: UiTheme, variant: 'default' | 'enclosed'): Read[] =>
  [false, true].flatMap((pressed) =>
    ROLES.map((color) => {
      const paint = tabsPaint(theme, {
        variant,
        size: 'md',
        density: 'normal',
        color,
        orientation: 'horizontal',
        scrollable: false,
        centered: false,
        viewportWidth: undefined,
      });
      const state = { selected: true, disabled: false, pressed };
      return { ink: colour(paint.label(state)), over: ground(paint.tab(state)) };
    }),
  );

const button = (theme: UiTheme, variant: 'ghost' | 'text' | 'outline'): Read[] =>
  ROLES.flatMap((role) => {
    const { label, container, pressed, pressedInk } = paintFor(theme, variant, role, buttonPalette(theme, role), false);
    return [
      { ink: colour(label), over: ground(container) },
      { ink: pressedInk ?? colour(label), over: ground(pressed) },
    ];
  });

const badge = (theme: UiTheme, variant: 'outline' | 'glass' | 'secondary'): Read[] =>
  ROLES.map((color) => ({
    ink: colour(badgeTextStyle(theme, variant, 'md', color)),
    over: ground(badgeBoxStyle(theme, { variant, size: 'md', color, glow: false })),
  }));

/** A label on a tint of its own hue has no floor yet (FUT-7182): it is held to what it read before, whatever that was. */
const TINT = Infinity;

/** Each painter with the ratio past which it may read lower than before: the declared one, on the bare page. */
const PAINTERS: Array<[string, (theme: UiTheme) => Read[], number | 'text']> = [
  ['outlined Chip', (theme) => chip(theme, 'outlined', false), TINT],
  ['outlined Chip, selected', (theme) => chip(theme, 'outlined', true), TINT],
  ['soft Chip', (theme) => chip(theme, 'soft', false), 'text'],
  ['Tabs', (theme) => tabs(theme, 'default'), TINT],
  ['enclosed Tabs', (theme) => tabs(theme, 'enclosed'), TINT],
  ['ghost Button', (theme) => button(theme, 'ghost'), 'text'],
  ['text Button', (theme) => button(theme, 'text'), 'text'],
  ['outline Button', (theme) => button(theme, 'outline'), 'text'],
  ['outline Badge', (theme) => badge(theme, 'outline'), 'text'],
  ['glass Badge', (theme) => badge(theme, 'glass'), TINT],
  ['secondary Badge', (theme) => badge(theme, 'secondary'), TINT],
  ['Switch label', (theme) => [{ ink: colour(labelTextStyle(theme, false)), over: 'transparent' }], 'text'],
];

describe.each(PAINTERS)('%s', (_name, reads, floor) => {
  it.each(MODES)('reads no lower than before at 4.5 and at 7, %s', (mode) => {
    for (const seed of SEEDS) {
      for (const text of [4.5, 7]) {
        const { now, before } = themes(mode, seed, text);
        notLower(now, reads(now), reads(before), floor === 'text' ? text : floor, `${seed ?? 'default'} at ${text}`);
      }
    }
  });
});
