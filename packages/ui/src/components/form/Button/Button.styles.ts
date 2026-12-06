import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { heldFocusRing } from './Button.held';
import { BUTTON_SIZES, ICON_ONLY_PADDING as ICON_ONLY_PADDING_PX } from './Button.metrics';
import { asFieldSize, fieldHeight } from '../../../tokens/field-height';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { variantStyles } from './Button.variants';
import type { ColorPalette } from './Button.variants';

export { buttonInk } from './Button.variants';

// The pulse ring, its spread through the theme's type scale.
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, 15)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

export type { ColorPalette } from './Button.variants';

const shade = (
  palette: ColorPalette | undefined,
  key: 'dark' | 'light',
  fallback: ColorPalette,
): string => palette?.[key] || palette?.main || fallback[key];

/** `neutral` has no MUI palette entry, so its four shades come from grey. */
const neutralPalette = (theme: Theme): ColorPalette => controlNeutral(theme);

export const getColorFromTheme = (theme: Theme, color: string): ColorPalette => {
  if (color === 'neutral') return neutralPalette(theme);

  const colorMap: Record<string, ColorPalette> = {
    primary: theme.palette.primary as ColorPalette,
    secondary: theme.palette.secondary as ColorPalette,
    success: theme.palette.success as ColorPalette,
    warning: theme.palette.warning as ColorPalette,
    info: theme.palette.info as ColorPalette,
    danger: theme.palette.error as ColorPalette,
  };

  const fallback = theme.palette.primary as ColorPalette;
  const palette = colorMap[color] || fallback;

  // Ensure palette has required properties
  return {
    main: palette?.main || fallback.main,
    dark: shade(palette, 'dark', fallback),
    light: shade(palette, 'light', fallback),
    contrastText: palette?.contrastText || absoluteInk(theme).white,
  };
};

/** A size's padding and its type in design px, read through the type scale. */
interface WebButtonSize {
  paddingYPx: number;
  paddingXPx: number;
  fontPx: number;
}

// Derived from `Button.metrics.ts`, which the native `Button` reads too — one
// table, so a size cannot differ between the renderers.
const SIZE_MAP: Record<string, WebButtonSize> = Object.fromEntries(
  Object.entries(BUTTON_SIZES).map(([size, m]) => [
    size,
    { paddingYPx: m.paddingVertical, paddingXPx: m.paddingHorizontal, fontPx: m.fontSize },
  ]),
);

/** What an unrecognised size falls back to, named so indexing can never be undefined. */
const DEFAULT_SIZE: WebButtonSize = SIZE_MAP.md as WebButtonSize;

const sizeOf = (size: string): WebButtonSize => SIZE_MAP[size] ?? DEFAULT_SIZE;

/**
 * A BUTTON THAT IS ONLY AN ICON IS SQUARE.
 *
 * MUI puts a 64px `min-width` on every button, which is right for a label and
 * wrong for a glyph: three dots in a 64px slab reads as a button that failed to
 * load its text, and at the end of a dense row it claims space the row needs.
 * The horizontal padding goes too — a square of padding round a square glyph —
 * and so does the gap MUI reserves beside a start/end icon, since there is
 * nothing on the other side of it.
 *
 * Derived, not declared: a button with an `icon` and no children can only be an
 * icon button, so no consumer has to opt in and none can forget to.
 */
const iconOnlyPadding = (theme: Theme, size: string): string => {
  const bySize: Record<string, number> = ICON_ONLY_PADDING_PX;
  return rem(theme, bySize[size] ?? ICON_ONLY_PADDING_PX.md);
};

const iconOnlySize = (theme: Theme, size: string): CSSObject => ({
  minWidth: 0,
  padding: iconOnlyPadding(theme, size),
  fontSize: rem(theme, sizeOf(size).fontPx),
  '& .MuiButton-startIcon, & .MuiButton-endIcon': { margin: 0 },
});

/**
 * The size styles for a button, square when it carries nothing but an icon.
 *
 * The HEIGHT is the theme's field height for the size (`tokens/field-height`),
 * so a button stands level with the field beside it: the vertical padding goes
 * and the label is centred in a box at least that tall — a label that wraps
 * still grows it. An icon-only button is that height on every side.
 */
export const buttonSize =
  (size: string, iconOnly: boolean) =>
  (theme: Theme): CSSObject => {
    const height = fieldHeight(theme, asFieldSize(size));
    if (iconOnly) return { ...iconOnlySize(theme, size), padding: 0, minWidth: height, minHeight: height };
    const { paddingYPx, paddingXPx, fontPx } = sizeOf(size);
    return { padding: rems(theme, paddingYPx, paddingXPx), fontSize: rem(theme, fontPx), minHeight: height, paddingTop: 0, paddingBottom: 0 };
  };

/**
 * THE PRESS RIPPLE AND THE FOCUS PULSATE PAINT UNDER THE LABEL (FUT-4861).
 *
 * MUI appends `.MuiTouchRipple-root` as the last child, absolutely positioned
 * at `z-index: 0`, so it painted OVER the label: a contained button held down
 * dropped its label to 2.9 to 3.5:1, and the focus pulsate (the only keyboard
 * focus indicator an outline or text button has) read 2.95 to 4.17:1 over it.
 *
 * `isolation: isolate` makes the button its own stacking context, so a
 * `z-index: -1` ripple stays ABOVE the button's own surface (fill, gradient,
 * border) and BELOW everything in flow: the label, the icons. The DOM is MUI's
 * own: no wrapper, no z-index on the content. MUI's root is already
 * `position: relative`, so the context changes nothing among its siblings.
 *
 * Not when `pulse` is set: a pulse button's `::after` sits at `z-index: -1` and
 * is meant to paint BEHIND the fill, which a context of its own would turn
 * into a layer over it. A pulse button keeps MUI's ripple layer, exactly as before.
 */
export const rippleUnderLabelStyles = (pulse?: boolean): CSSObject =>
  pulse
    ? {}
    : {
        isolation: 'isolate',
        '& .MuiTouchRipple-root': { zIndex: -1 },
      };

/**
 * MUI centres icons with a negative margin that fights our own padding, so the
 * flex alignment is restated here rather than fought with `!important`.
 */
export const iconAlignmentStyles = (theme: Theme): CSSObject => ({
  '& .MuiButton-startIcon, & .MuiButton-endIcon': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: 0,
    verticalAlign: 'middle',
    '& > *': {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      lineHeight: 0,
    },
  },
  '& .MuiButton-startIcon': {
    marginRight: theme.spacing(0.5),
  },
  '& .MuiButton-endIcon': {
    marginLeft: theme.spacing(0.5),
  },
});

/**
 * THE VARIANTS THAT PAINT NO SURFACE OF THEIR OWN DRAW A KEYBOARD RING (FUT-5521).
 *
 * MUI's ButtonBase sets `outline: 0`, and an `outline`, `text` or `ghost` button
 * has no fill whose change could say where focus is: all it had was the faint
 * focus pulsate, which is no cue at all with `ripple={false}`. They take the
 * same two-tone ring a held button draws (an ink ring in a halo of the page
 * surface), so it reads on any ground, light or dark, and on any brand colour.
 * `:focus-visible` only, so a mouse click leaves nothing behind. The filled
 * variants keep their own look: their fill is the cue.
 */
const RINGED_VARIANTS: ReadonlySet<string> = new Set(['outline', 'text', 'ghost']);

export const buttonVariantStyles = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): CSSObject => ({
  ...variantStyles(theme, variant, palette, color),
  ...(RINGED_VARIANTS.has(variant ?? '') ? heldFocusRing(theme) : {}),
});

// Glow effect - applied with !important to override variant shadows
const glowStyles = (theme: Theme, palette: ColorPalette): CSSObject => ({
  boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(palette.main, 0.6)}, ${rems(theme, 0, 0, 40, 10)} ${alpha(palette.main, 0.3)} !important`,
  filter: 'brightness(1.05)',
  '&:hover': {
    boxShadow: `${rems(theme, 0, 0, 25, 8)} ${alpha(palette.main, 0.7)}, ${rems(theme, 0, 0, 50, 15)} ${alpha(palette.main, 0.4)} !important`,
    filter: 'brightness(1.1)',
    transform: `translateY(${rem(theme, -2)}) scale(1.02)`,
  },
});

// Pulse animation using pseudo-element
const pulseStyles = (theme: Theme, palette: ColorPalette): CSSObject => ({
  position: 'relative',
  overflow: 'visible',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: '100%',
    height: '100%',
    borderRadius: 'inherit',
    transform: 'translate(-50%, -50%)',
    backgroundColor: palette.main,
    opacity: 0.3,
    animation: `${pulseAnimation(theme)} 2s infinite`,
    pointerEvents: 'none',
    zIndex: -1,
  },
});

/**
 * glow and pulse are independent flags. The three combinations used to be spelled
 * out one by one, but each is just the union of whichever flags are set.
 */
export const buttonEmphasisStyles = (
  theme: Theme,
  palette: ColorPalette,
  glow?: boolean,
  pulse?: boolean,
): CSSObject => ({
  ...(glow ? glowStyles(theme, palette) : {}),
  ...(pulse ? pulseStyles(theme, palette) : {}),
});

/**
 * `underline` (FUT-6094): the label underlined in its own ink, on the root so
 * the label stays the caller's plain string and keeps the button's own type —
 * weight, letter-spacing, line-height. MUI's root writes
 * `&:hover { text-decoration: none }` (a link-shaped button loses its line on
 * hover), so the hover is restated under its own key: a plain `'&:hover'` key
 * here would replace the variant's hover object when the two are spread.
 * The line is `currentColor`, so a disabled button greys it with the label; a
 * loading label is transparent under its spinner, and so is its line.
 */
export const buttonUnderlineStyles: CSSObject = {
  textDecoration: 'underline',
  '&:hover, &:focus-visible, &:active': { textDecoration: 'underline' },
};
