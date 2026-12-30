import { darken, lighten } from '../../../tokens/color';
import { ABSOLUTE_INK, NEUTRAL_RAMP } from '../../../tokens/absolute-ink.core';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { pxAsDp, type BoxPx } from '../../layout/Box/box-px';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/**
 * THE NUMBERS BOTH `Button` RENDERERS DRAW WITH.
 *
 * `Button.styles.ts` (web, emotion) and `Button.native.tsx` (React Native)
 * read this one table. The web turns the px into rem and the padding into a
 * shorthand string; native uses the numbers as they are. Neither restates a
 * value, which is what keeps a native `md` button 16px tall of padding and
 * 16px of type exactly like the web one.
 */
export interface ButtonSizeMetrics {
  paddingHorizontal: number;
  fontSize: number;
}

export const BUTTON_SIZES: Record<SizeValue, ButtonSizeMetrics> = {
  xs: { paddingHorizontal: 8, fontSize: 12 },
  sm: { paddingHorizontal: 12, fontSize: 14 },
  md: { paddingHorizontal: 16, fontSize: 16 },
  lg: { paddingHorizontal: 20, fontSize: 18 },
  xl: { paddingHorizontal: 24, fontSize: 20 },
};

/**
 * `dense`: each size's inline padding one step down the table above (`sm`
 * takes the `xs` 8, `md` the `sm` 12…); `xs`, with no size under it, takes the
 * same 4px step.
 */
export const DENSE_STEP = 4;
export const BUTTON_DENSE_PADDING: Record<SizeValue, number> = {
  xs: BUTTON_SIZES.xs.paddingHorizontal - DENSE_STEP,
  sm: BUTTON_SIZES.sm.paddingHorizontal - DENSE_STEP,
  md: BUTTON_SIZES.md.paddingHorizontal - DENSE_STEP,
  lg: BUTTON_SIZES.lg.paddingHorizontal - DENSE_STEP,
  xl: BUTTON_SIZES.xl.paddingHorizontal - DENSE_STEP,
};

/** A button that is only an icon is square: uniform padding, no min-width. */
export const ICON_ONLY_PADDING: Record<SizeValue, number> = {
  xs: 2,
  sm: 5,
  md: 7,
  lg: 9,
  xl: 11,
};

/**
 * The start/end icon slot's font-size, in px — MUI's `medium` value, pinned
 * (12-74).
 *
 * MUI sizes that slot off its OWN `size` prop, writing 18/20/22 onto the first
 * child of `.MuiButton-startIcon`. We never passed a `size`, so every button in
 * every size has always drawn medium's 20px; now that `size` IS forwarded — so
 * the rendered class finally names the size the button actually is — the number
 * would start moving with it.
 *
 * WHAT THAT ACTUALLY REACHES, measured in a browser rather than assumed: this
 * Button renders its own wrapper span around the icon (it carries the child
 * test id), so MUI's rule lands on the WRAPPER and reaches the glyph only when
 * the glyph takes its size by inheritance — `fontSize="inherit"`, an em-sized
 * SVG, a text or emoji glyph. With the pin removed, such a glyph measured 18px
 * at `xs`/`sm` and 22px at `lg`/`xl` against the 20px it has always been. An
 * icon carrying an absolute size of its own does not move at all: a default
 * `SvgIcon` stayed 24×24 across all five.
 *
 * A silent resize of the inherited case is still a design decision arriving as
 * a side effect of a class-name fix, so it is pinned to what shipped before —
 * `Button.tsx` puts it on that same wrapper. Scaling the glyph with the button
 * is a ticket of its own.
 */
export const BUTTON_ICON_GLYPH_SIZE = 20;

export const BUTTON_FONT_WEIGHT = 500;
/** Between the icon and the label: `theme.spacing(0.5)`. */
export const BUTTON_ICON_GAP_UNITS = 0.5;
export const BUTTON_SPINNER_SIZE = 16;
/** MUI's `line-height` for button text. */
export const BUTTON_LINE_HEIGHT = 1.75;

/** The wash behind an outline, ghost or text button while it is hovered or pressed. */
export const BUTTON_WASH_ALPHA = 0.1;
/** The mark a held `outline`, `text`, `ghost` or `glass` button draws inside its edge, in its label's ink (FUT-8231). */
export const PRESS_RING_WIDTH = 2;

/**
 * Whether that mark is a line along the bottom edge in place of a ring: an
 * `inline` button, or one with no `paddingX` to speak of, has its first and
 * last letters at the sides, and a ring would run through them.
 */
export const pressesOnALine = ({ inline, tapSize, sides }: { inline?: boolean; tapSize?: number | BoxPx; sides?: number | BoxPx }): boolean =>
  inline === true || (tapSize === undefined && sides !== undefined && Number(pxAsDp(sides)) < 2 * PRESS_RING_WIDTH);

/** The mark as a shadow, which takes no room and leaves the outline to the keyboard focus; `width` as each renderer writes a length. */
export const pressMark = (line: boolean, width: string, ink: string): string =>
  line ? `inset 0 -${width} 0 0 ${ink}` : `inset 0 0 0 ${width} ${ink}`;
export const GLASS_BACKGROUND_ALPHA = 0.1;
export const GLASS_BACKGROUND_ALPHA_PRESSED = 0.2;
export const GLASS_BORDER_ALPHA = 0.2;
export const GLOW_INNER_ALPHA = 0.6;
export const GLOW_OUTER_ALPHA = 0.3;
export const GLOW_RADIUS = 20;
export const PULSE_ALPHA = 0.3;
export const PULSE_DURATION_MS = 2000;
export const PULSE_SPREAD = 15;

/**
 * `neutral` has no palette slot of its own in MUI, so `Button.styles.ts` has
 * always drawn it from three greys. Same three greys here.
 */
export function buttonPalette(theme: UiTheme, color: ColorValue): UiPaletteColor {
  if (color === 'neutral') {
    return {
      main: NEUTRAL_RAMP[700],
      dark: NEUTRAL_RAMP[800],
      light: NEUTRAL_RAMP[500],
      contrastText: ABSOLUTE_INK.white,
    };
  }
  return theme.palette[color];
}

/**
 * The label colour for `ghost` and `text`: one step darker than `main` in
 * light mode (lighter in dark), because `main` is chosen to sit UNDER white and
 * is not legible AS text on a tinted surface. See the web `quietInk`. A ground
 * with one ink for every label (`palette.labelInk`) wins over both.
 */
export const quietInk = (theme: UiTheme, palette: UiPaletteColor): string =>
  theme.palette.labelInk ?? (theme.mode === 'dark' ? lighten(palette.main, 0.35) : darken(palette.main, 0.3));

/** Gradients run between two related hues; the named colours pick a specific pair. */
export function gradientStops(
  theme: UiTheme,
  color: ColorValue,
  palette: UiPaletteColor,
): [string, string] {
  switch (color) {
    case 'primary':
      return [theme.palette.primary.main, theme.palette.secondary.main];
    case 'secondary':
      return [theme.palette.secondary.main, theme.palette.primary.main];
    case 'success':
    case 'warning':
      return [theme.palette[color].light, theme.palette[color].dark];
    case 'danger':
      return [theme.palette.danger.light, theme.palette.danger.dark];
    default:
      return [palette.main, palette.dark];
  }
}

/** `inline`'s own line on a phone or a touch screen: 40px, a fingertip's reach (docs RESPONSIVE §4.2). */
export { TAP_FLOOR_PX as INLINE_TAP_HEIGHT } from '../../../platform/tap-reach';

/** `shape="pill"`: past half of any button's height, so each end is a half circle. */
export const BUTTON_PILL_RADIUS = 999;
