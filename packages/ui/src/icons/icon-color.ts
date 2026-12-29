import type { IconInk } from './Icon.types';
import { holdOnWash } from '../components/typography/Text/Text.ink';
import { cardFill, inkHere } from '../tokens/words-on-fill';
import { COLOR_VALUES, type ColorValue } from '../tokens/vocabulary';
import type { UiTheme } from '../tokens/theme';

const isColorValue = (color: string): color is ColorValue =>
  (COLOR_VALUES as readonly string[]).includes(color);

/**
 * A role's `main` held at the theme's `nonText` contrast on every ground a pressable
 * row lays, through `Text ink="onWash"`'s own solver and grounds.
 */
const washFill = (theme: UiTheme, main: string): string => {
  const { mode, text, background, action } = theme.palette;
  return holdOnWash(
    main,
    { mode, text, paper: background.paper, page: background.default, washes: [action.hover, action.selected], theme },
    'nonText',
  );
};

/** `color` as the theme gives it, and held at the theme's `nonText` on the colours of a `gradient` Card around it. */
const markHere = (theme: UiTheme, color: string): string => (cardFill(theme) ? inkHere(theme, { ink: color, as: 'nonText' }) : color);

/**
 * The fill for an icon's `color` prop, on either renderer.
 *
 * A house colour resolves to the palette slot's `main`, held on the washes with
 * `ink="onWash"` ({@link markHere} otherwise); `inherit` is the caller's problem (the web passes
 * `currentColor`, native the text colour); any other string is taken as a CSS
 * colour and passed through.
 */
export function iconFill(theme: UiTheme, color: string | undefined, inherit: string, ink: IconInk = 'main'): string {
  if (color === undefined || color === 'inherit') return inherit;
  if (isColorValue(color)) {
    if (color === 'neutral') return markHere(theme, theme.palette.text.secondary);
    const { main } = theme.palette[color];
    return ink === 'onWash' ? washFill(theme, main) : markHere(theme, main);
  }
  return color;
}
