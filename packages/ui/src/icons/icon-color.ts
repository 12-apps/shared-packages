import type { IconInk } from './Icon.types';
import { holdOnWash } from '../components/typography/Text/Text.ink';
import { COLOR_VALUES, type ColorValue } from '../tokens/vocabulary';
import type { UiTheme } from '../tokens/theme';
import { onWhiteGround } from '../tokens/white-ground';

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

/** A glyph on a ground that is white by day and by night: a role's own tone for it, or the day's body ink with no role. */
const onWhiteFill = ({ palette, hostBlack }: UiTheme, color: string | undefined): string =>
  onWhiteGround({ hostBlack, ...palette }, color !== undefined && isColorValue(color) && color !== 'neutral' ? palette[color].main : undefined);

/**
 * The fill for an icon's `color` prop, on either renderer.
 *
 * A house colour resolves to the palette slot's `main`, held on the washes with
 * `ink="onWash"`, or to the ink that reads on it with `onFill`, or to
 * the tone that reads on white with `onWhite`; `inherit` is the caller's problem (the web passes
 * `currentColor`, native the text colour); any other string is taken as a CSS
 * colour and passed through.
 */
export function iconFill(theme: UiTheme, color: string | undefined, inherit: string, ink: IconInk = 'main'): string {
  if (ink === 'onWhite') return onWhiteFill(theme, color);
  if (color === undefined || color === 'inherit') return inherit;
  if (isColorValue(color)) {
    if (color === 'neutral') return theme.palette.text.secondary;
    const { main, contrastText } = theme.palette[color];
    if (ink === 'onFill') return contrastText;
    return ink === 'onWash' ? washFill(theme, main) : main;
  }
  return color;
}
