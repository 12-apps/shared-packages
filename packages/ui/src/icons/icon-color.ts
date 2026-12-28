import type { IconInk } from './Icon.types';
import { BOUNDARY_MIN_CONTRAST } from '../components/form/Button/Button.hover';
import { holdOnWash } from '../components/typography/Text/Text.ink';
import { COLOR_VALUES, type ColorValue } from '../tokens/vocabulary';
import type { UiTheme } from '../tokens/theme';

const isColorValue = (color: string): color is ColorValue =>
  (COLOR_VALUES as readonly string[]).includes(color);

/**
 * A role's `main` held at the 3:1 non-text floor on every ground a pressable
 * row lays, through `Text ink="onWash"`'s own solver and grounds.
 */
const washFill = (theme: UiTheme, main: string): string => {
  const { mode, text, background, action } = theme.palette;
  return holdOnWash(
    main,
    { mode, text, paper: background.paper, page: background.default, washes: [action.hover, action.selected] },
    BOUNDARY_MIN_CONTRAST,
  );
};

/**
 * The fill for an icon's `color` prop, on either renderer.
 *
 * A house colour resolves to the palette slot's `main`, held on the washes with
 * `ink="onWash"`; `inherit` is the caller's problem (the web passes
 * `currentColor`, native the text colour); any other string is taken as a CSS
 * colour and passed through.
 */
export function iconFill(theme: UiTheme, color: string | undefined, inherit: string, ink: IconInk = 'main'): string {
  if (color === undefined || color === 'inherit') return inherit;
  if (isColorValue(color)) {
    if (color === 'neutral') return theme.palette.text.secondary;
    const { main } = theme.palette[color];
    return ink === 'onWash' ? washFill(theme, main) : main;
  }
  return color;
}
