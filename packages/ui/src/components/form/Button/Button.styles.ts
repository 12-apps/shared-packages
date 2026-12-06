import { alpha, darken, keyframes, lighten } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { heldFocusRing } from './Button.held';
import { BUTTON_SIZES, ICON_ONLY_PADDING as ICON_ONLY_PADDING_PX } from './Button.metrics';
import { asFieldSize, fieldBorder, fieldHeight } from '../../../tokens/field-height';
import { absoluteInk, controlNeutral, inkPair } from '../../../tokens/ink';
import { getContrastRatio } from '../../../tokens/color';
import { rem, rems } from '../../../tokens/relative';
import { inkOver } from '../../../tokens/theme';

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

interface ColorPalette {
  main: string;
  dark: string;
  light: string;
  contrastText: string;
}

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

// Gradients run between two related hues; the named colours pick a specific pair,
// anything else runs from its own main to its own dark.
const GRADIENT_PAIRS: Record<string, (theme: Theme) => [string, string]> = {
  primary: (theme) => [theme.palette.primary.main, theme.palette.secondary.main],
  secondary: (theme) => [theme.palette.secondary.main, theme.palette.primary.main],
  success: (theme) => [theme.palette.success.light, theme.palette.success.dark],
  warning: (theme) => [theme.palette.warning.light, theme.palette.warning.dark],
  danger: (theme) => [theme.palette.error.light, theme.palette.error.dark],
};

const gradientStops = (theme: Theme, color: string, palette: ColorPalette): [string, string] =>
  GRADIENT_PAIRS[color]?.(theme) ?? [palette.main, palette.dark];

const gradientFor = (theme: Theme, color: string, palette: ColorPalette): string => {
  const [from, to] = gradientStops(theme, color, palette);
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
};

/**
 * The label colour for `gradient`, which used to be `#fff` outright (FUT-1924).
 *
 * Every other filled variant reads `palette.contrastText`, derived from `main`
 * — so a white-labelled host handing the library a pale brand got dark ink on
 * its solid buttons and white ink on its gradient one. That store had exactly
 * one button in the library whose label it could not read, in LIGHT mode,
 * before dark mode existed anywhere.
 *
 * `contrastText` is still not the right thing to read, and that is why this
 * goes through {@link inkOver}: a gradient is TWO fills, the named pairs run
 * light-to-dark, and an ink chosen against `main` says nothing about the end
 * the gradient actually reaches. Both stops go in, and the ink has to survive
 * the worse of them.
 */
const gradientInk = (theme: Theme, color: string, palette: ColorPalette): string =>
  inkOver(gradientStops(theme, color, palette), palette.contrastText || absoluteInk(theme).white, inkPair(theme));

/**
 * The label colour for the two variants that paint no background of their own.
 *
 * `ghost` and `text` used `palette.main` directly, which is the same mistake
 * the Alert made with its body text: a palette's `main` is chosen to sit UNDER
 * white — it is the fill of a solid button — and it is not chosen to be read AS
 * text. `#6366F1`, the default primary, is 3.6:1 on white and worse on any
 * tinted surface, so a "Cancelar" or an "Agora não" placed on a coloured panel
 * turned into a smudge. That is precisely where these two variants belong: they
 * exist to be the quiet option NEXT to a solid one, so they are the buttons
 * most likely to be sitting on something other than plain paper.
 *
 * One step darker (lighter, on a dark theme) keeps the hue the caller asked for
 * and buys the contrast back. `main` still drives the hover wash and every
 * bordered variant, so nothing that was already legible moves.
 */
const quietInk = (theme: Theme, palette: ColorPalette): string =>
  theme.palette.mode === 'dark' ? lighten(palette.main, 0.35) : darken(palette.main, 0.3);

/** WCAG 2.1 AA for normal-size text: what a label needs from the fill under it. */
const LABEL_MIN_CONTRAST = 4.5;
const HOVER_STEP = 0.04;

/**
 * THE SOLID HOVER FILL, KEPT UNDER ITS OWN LABEL AT AA (FUT-6356).
 *
 * The hover used to paint `palette.dark` whatever the label was. That token is
 * a border and a gradient end, never chosen to sit under text: in a dark theme
 * the ink is dark and `dark` is the DARKER step, so the label fell from 6.97:1
 * at rest to 3.83:1 hovered (every InlineConfirm verb, in night mode).
 *
 * The shift is kept: `palette.dark` is used as is when it already holds AA,
 * and otherwise stepped towards the side that separates it from the label (up
 * for a dark label, down for a light one) until it does. The first passing
 * step is taken, so the fill still moves away from `main` by as much as AA lets
 * it. A fill that cannot reach AA at all (the ink is the culprit) is returned
 * at the farthest step rather than throwing inside a style function.
 */
const solidHoverFill = (theme: Theme, palette: ColorPalette, ink: string): string => {
  const measure = (fill: string): number => {
    try {
      return getContrastRatio(ink, fill);
    } catch {
      return LABEL_MIN_CONTRAST;
    }
  };
  if (measure(palette.dark) >= LABEL_MIN_CONTRAST) return palette.dark;
  const { white, black } = absoluteInk(theme);
  const towardsLight = measure(white) > measure(black);
  let fill = palette.dark;
  for (let amount = HOVER_STEP; amount <= 1 + 1e-9; amount += HOVER_STEP) {
    fill = towardsLight ? lighten(palette.dark, amount) : darken(palette.dark, amount);
    if (measure(fill) >= LABEL_MIN_CONTRAST) return fill;
  }
  return fill;
};

const VARIANT_STYLES: Record<
  string,
  (theme: Theme, palette: ColorPalette, color: string) => CSSObject
> = {
  solid: (theme, palette) => {
    const ink = palette.contrastText || absoluteInk(theme).white;
    return {
      backgroundColor: palette.main,
      color: ink,
      '&:hover': {
        backgroundColor: solidHoverFill(theme, palette, ink),
        transform: `translateY(${rem(theme, -2)})`,
        boxShadow: theme.shadows[8],
      },
    };
  },
  // A NEUTRAL outline is a field-row control ("Mais", "Exibir", "Cancelar"), so
  // it rests on the one field border and writes in the theme's own text ink —
  // a ROLE, which turns with the mode. It used to write in grey 700, a step on
  // a ramp MUI keeps the same in dark: dark on dark, 2.18:1 on a dark bar, so a
  // live "Descartar" read as disabled. A coloured outline keeps its colour,
  // which is the point of asking for one.
  // Its hover draws from the same role, so it does not dim to grey 800 on a dark ground.
  outline: (theme, palette, color) => {
    const ink = color === 'neutral' ? theme.palette.text.primary : palette.main;
    return {
      backgroundColor: 'transparent',
      color: ink,
      border: color === 'neutral' ? fieldBorder(theme) : `1px solid ${palette.main}`,
      '&:hover': {
        backgroundColor: alpha(ink, 0.1),
        borderColor: color === 'neutral' ? theme.palette.text.secondary : palette.dark,
      },
    };
  },
  ghost: (theme, palette) => ({
    backgroundColor: 'transparent',
    color: quietInk(theme, palette),
    '&:hover': {
      backgroundColor: alpha(palette.main, 0.1),
    },
  }),
  text: (theme, palette) => ({
    backgroundColor: 'transparent',
    color: quietInk(theme, palette),
    border: `none`,
    '&:hover': {
      backgroundColor: alpha(palette.main, 0.1),
    },
    '&.active': {
      backgroundColor: alpha(palette.main, 0.1),
      color: quietInk(theme, palette),
    },
  }),
  glass: (theme, palette) => ({
    backgroundColor: alpha(theme.palette.background.paper, 0.1),
    backdropFilter: `blur(${rem(theme, 20)})`,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    color: palette.main,
    '&:hover': {
      backgroundColor: alpha(theme.palette.background.paper, 0.2),
      transform: `translateY(${rem(theme, -2)})`,
    },
  }),
  gradient: (theme, palette, color) => ({
    background: gradientFor(theme, color, palette),
    color: gradientInk(theme, color, palette),
    '&:hover': {
      filter: 'brightness(1.1)',
      transform: `translateY(${rem(theme, -2)})`,
      boxShadow: theme.shadows[12],
    },
  }),
};

/** The colour a variant paints its label in, or `undefined` for a variant with none of its own. */
export const buttonInk = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): string | undefined => VARIANT_STYLES[variant ?? '']?.(theme, palette, color).color as string | undefined;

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
  ...(VARIANT_STYLES[variant ?? '']?.(theme, palette, color) ?? {}),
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
