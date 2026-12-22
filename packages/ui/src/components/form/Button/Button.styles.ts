import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { focusRingStyles } from './Button.focus';
import { BUTTON_SIZES, ICON_ONLY_PADDING as ICON_ONLY_PADDING_PX, INLINE_TAP_HEIGHT } from './Button.metrics';
import { CARD_INK_VAR } from '../../../provider/card-ink';
import { themeContrast } from '../../../tokens/contrast';
import { asFieldSize, fieldHeight } from '../../../tokens/field-height';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { phoneOrTouchQuery } from '../../../tokens/phone-or-touch';
import { rem, rems } from '../../../tokens/relative';
import { glowBrightness } from './Button.hover';
import { buttonInk, buttonLabelFills, variantStyles } from './Button.variants';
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
    hover: palette?.hover,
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

export const buttonVariantStyles = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): CSSObject => ({
  ...variantStyles(theme, variant, palette, color),
  ...focusRingStyles(theme, variant),
});

/** The glow's look: the `brightness()` it lays over the button at rest and hovered. */
const GLOW_REST_BRIGHTNESS = 1.05;
const GLOW_HOVER_BRIGHTNESS = 1.1;

/**
 * The glow's brightness for this variant's label and fills, held at AA
 * (FUT-7096): the look where the brightened pair still makes 4.5:1, stepped
 * down toward 1 where it would not. With no variant to read, the look.
 */
const glowFactor = (theme: Theme, look: number, variant: string | undefined, palette: ColorPalette, color: string): number => {
  const ink = buttonInk(theme, variant, palette, color);
  if (ink === undefined) return look;
  const grounds = [theme.palette.background.default, theme.palette.background.paper];
  return glowBrightness(look, ink, buttonLabelFills(theme, variant, palette, color), grounds, themeContrast(theme).text);
};

// Glow effect - applied with !important to override variant shadows. Its
// `&:hover` replaces the variant's (Button.tsx spreads it after), so a variant
// that holds its own hover filter (the gradient's, held for its label) keeps it.
const glowStyles = (theme: Theme, palette: ColorPalette, variant?: string, color = 'primary'): CSSObject => {
  const ownHover = variantStyles(theme, variant, palette, color)['&:hover'] as CSSObject | undefined;
  return {
    boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(palette.main, 0.6)}, ${rems(theme, 0, 0, 40, 10)} ${alpha(palette.main, 0.3)} !important`,
    filter: `brightness(${glowFactor(theme, GLOW_REST_BRIGHTNESS, variant, palette, color)})`,
    '&:hover': {
      boxShadow: `${rems(theme, 0, 0, 25, 8)} ${alpha(palette.main, 0.7)}, ${rems(theme, 0, 0, 50, 15)} ${alpha(palette.main, 0.4)} !important`,
      filter: ownHover?.filter ?? `brightness(${glowFactor(theme, GLOW_HOVER_BRIGHTNESS, variant, palette, color)})`,
      transform: `translateY(${rem(theme, -2)}) scale(1.02)`,
    },
  };
};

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
  variant?: string,
  color?: string,
): CSSObject => ({
  ...(glow ? glowStyles(theme, palette, variant, color) : {}),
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

/**
 * `weight` and `minTapHeight` over the size's own styles: the theme's bold for
 * the label, and a height floor that is the larger of the size's field height
 * and the floor asked for (CSS `max()`), so it never lowers a taller size.
 */
export const buttonEmphasis =
  (size: string, weight: 'medium' | 'bold' | undefined, minTapHeight: number | undefined) =>
  (theme: Theme): CSSObject => ({
    ...(weight === 'bold' ? { fontWeight: theme.typography.fontWeightBold } : {}),
    ...(minTapHeight === undefined
      ? {}
      : { minHeight: `max(${fieldHeight(theme, asFieldSize(size))}, ${rem(theme, minTapHeight)})` }),
  });

/**
 * `inline`: the button takes the sentence's type and sits on its baseline, with
 * no padding and no minimum width, IN PLACE of the size's own styles (a size's
 * padding and height would break the line it sits in). On a phone or a touch
 * screen it takes its own line, as wide as its label and 40px tall
 * (`phoneOrTouchQuery`, the rule `Box` `below` `phoneOrTouch` hides its
 * separator by).
 */
export const buttonInline = (theme: Theme): CSSObject => ({
  padding: 0,
  minWidth: 0,
  verticalAlign: 'baseline',
  font: 'inherit',
  [phoneOrTouchQuery(theme)]: { display: 'flex', width: 'fit-content', minHeight: rem(theme, INLINE_TAP_HEIGHT) },
});

/**
 * What a SEE-THROUGH button (outline, ghost, text, glass) paints on a gradient
 * card. Its label is read on the card's fill, not on the page its own ink was
 * held for, so it writes the card's ink, with an edge of the same ink where it
 * lays no ground. On a paper written inside the card it keeps its own.
 */
export function inkedOnCard(styles: CSSObject, ink: string | null | undefined): CSSObject {
  if (!ink) return styles;
  const onCard = (own: unknown): string => `var(${CARD_INK_VAR}, ${String(own)})`;
  const bare = styles.backgroundColor === 'transparent';
  const inked = (part: CSSObject = {}): CSSObject => ({
    ...part,
    ...(part.color ? { color: onCard(part.color) } : {}),
    ...(part.border && bare ? { border: String(part.border).replace(/ solid (.+)$/, (_, own) => ` solid ${onCard(own)}`) } : {}),
    ...(part.borderColor ? { borderColor: onCard(part.borderColor) } : {}),
  });
  return { ...inked(styles), '&:hover': inked(styles['&:hover'] as CSSObject), '&.active': inked(styles['&.active'] as CSSObject) };
}
