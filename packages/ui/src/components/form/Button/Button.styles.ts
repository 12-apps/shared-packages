import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { focusRingStyles } from './Button.focus';
import { BUTTON_SIZES, DENSE_STEP, INLINE_TAP_HEIGHT, type ButtonSizeMetrics } from './Button.metrics';
import { asFieldSize, fieldHeight } from '../../../tokens/field-height';
import { isReadable } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { outlinedAction } from '../../../tokens/control-ink';
import { glowBrightness } from '../../../tokens/held-pair';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { phoneOrTouchQuery } from '../../../tokens/phone-or-touch';
import { rem, rems } from '../../../tokens/relative';
import { type PaintedRole, roleTyped } from '../../../tokens/role-paint';
import { parsePx, type BoxPx } from '../../layout/Box/box-px';
import { lengthCss } from '../../layout/Box/box-px-css';
import type { TextSize } from '../../typography/Text/Text.base';
import { textStepOf } from '../../typography/Text/Text.metrics';
import { pressRippleStyles, quietPressStyles } from './Button.ripple';
import { buttonInk, buttonLabelFills, variantStyles } from './Button.variants';
import type { ColorPalette } from './Button.variants';

export { buttonInk, offStyles } from './Button.variants';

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

/** The colour names that are the theme's own; `danger` is its `error`, and an unknown one is `primary`. */
const THEME_COLORS = ['secondary', 'success', 'warning', 'info'] as const;

export const getColorFromTheme = (theme: Theme, color: string): ColorPalette => {
  // `neutral` has no MUI palette entry, so its four shades come from grey.
  if (color === 'neutral') return controlNeutral(theme);
  const fallback: ColorPalette = theme.palette.primary;
  const palette: ColorPalette = theme.palette[color === 'danger' ? 'error' : (THEME_COLORS.find((name) => name === color) ?? 'primary')] || fallback;
  const main = palette.main || fallback.main;
  // A host's palette can leave out all but `main`.
  return {
    ...palette,
    main,
    dark: palette.dark || main,
    light: palette.light || main,
    contrastText: palette.contrastText || absoluteInk(theme).white,
  };
};

/** A size's padding and type in design px (`Button.metrics.ts`, which the native `Button` reads too); an unrecognised size is `md`. */
export const sizeOf = (size: string): ButtonSizeMetrics => (BUTTON_SIZES as Record<string, ButtonSizeMetrics | undefined>)[size] ?? BUTTON_SIZES.md;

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
const iconOnlySize = (height: string): CSSObject => ({
  minWidth: height,
  minHeight: height,
  padding: 0,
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
    const { paddingHorizontal, fontSize } = sizeOf(size);
    return { fontSize: rem(theme, fontSize), ...(iconOnly ? iconOnlySize(height) : { padding: rems(theme, 0, paddingHorizontal), minHeight: height }) };
  };

/**
 * THE PRESS RIPPLE AND THE FOCUS PULSATE PAINT UNDER THE LABEL (FUT-4861).
 *
 * MUI appends `.MuiTouchRipple-root` as the last child, absolutely positioned
 * at `z-index: 0`, so it painted OVER the label: a contained button held down
 * dropped its label to 2.9 to 3.5:1, and the focus pulsate, which no variant
 * draws any more (`focusRippleFor`), read 2.95 to 4.17:1 over it.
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

const CENTRED: CSSObject = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' };

/**
 * MUI centres icons with a negative margin that fights our own padding, so the
 * flex alignment is restated here rather than fought with `!important`.
 */
export const iconAlignmentStyles = (theme: Theme): CSSObject => ({
  '& .MuiButton-startIcon, & .MuiButton-endIcon': {
    ...CENTRED,
    margin: 0,
    verticalAlign: 'middle',
    '& > *': { ...CENTRED, lineHeight: 0 },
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
export const GLOW_BRIGHTNESS = { rest: 1.05, hover: 1.1 };

/**
 * The glow's brightness for this variant's label and fills, held at the
 * theme's number (FUT-7096): the look where the brightened pair still makes it, stepped
 * down toward 1 where it would not. With no variant to read, the look. On a
 * soft ground (FUT-7256) `groundedStyles` measures the paint held there instead.
 */
const glowFactor = (theme: Theme, look: number, variant: string | undefined, palette: ColorPalette, color: string): number => {
  const ink = buttonInk(theme, variant, palette, color);
  if (ink === undefined) return look;
  const grounds = [theme.palette.background.default, theme.palette.background.paper];
  return glowBrightness(look, ink, buttonLabelFills(theme, variant, palette, color), grounds, resolveContrast(theme.contrast).text);
};

/** The button's colour at a `share` of itself. One no arithmetic reads (`var(--brand)`, `color(…)`) is mixed by the browser. */
const glowShade = (palette: ColorPalette, share: number): string =>
  isReadable(palette.main) ? roleTyped(palette, share) : `color-mix(in srgb, ${palette.main} ${share * 100}%, transparent)`;

// Glow effect - applied with !important to override variant shadows. Its
// `&:hover` replaces the variant's (Button.tsx spreads it after), so a variant
// that holds its own hover filter (the gradient's, held for its label) keeps it.
const glowStyles = (theme: Theme, palette: ColorPalette, variant: string | undefined, color: string): CSSObject => {
  const ownHover = variantStyles(theme, variant, palette, color)['&:hover'] as CSSObject | undefined;
  return {
    boxShadow: `${rems(theme, 0, 0, 20, 5)} ${glowShade(palette, 0.6)}, ${rems(theme, 0, 0, 40, 10)} ${glowShade(palette, 0.3)} !important`,
    filter: `brightness(${glowFactor(theme, GLOW_BRIGHTNESS.rest, variant, palette, color)})`,
    '&:hover': {
      boxShadow: `${rems(theme, 0, 0, 25, 8)} ${glowShade(palette, 0.7)}, ${rems(theme, 0, 0, 50, 15)} ${glowShade(palette, 0.4)} !important`,
      filter: ownHover?.filter ?? `brightness(${glowFactor(theme, GLOW_BRIGHTNESS.hover, variant, palette, color)})`,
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
  color = 'primary',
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

/** `labelAlign="start"`: the icon and the label from the start of the button, every line of the label too. */
export const buttonLabelStartStyles: CSSObject = { justifyContent: 'flex-start', textAlign: 'start' };

/** A `px(N)` height stands in place of the size's own; a design one is a floor under it (CSS `max()`), so it never lowers a taller size. */
const tapHeight = (theme: Theme, size: string, minTapHeight: number | BoxPx, iconOnly: boolean): CSSObject => {
  const asked = lengthCss(theme, minTapHeight);
  if (parsePx(minTapHeight) === null) return { minHeight: `max(${fieldHeight(theme, asFieldSize(size))}, ${asked})` };
  return { minHeight: asked, ...(iconOnly ? { minWidth: asked } : {}) };
};

/** `weight` and `minTapHeight` over the size's own styles: the theme's bold for the label, and the height asked for. */
export const buttonEmphasis =
  (size: string, weight: 'medium' | 'bold' | undefined, minTapHeight: number | BoxPx | undefined, iconOnly = false) =>
  (theme: Theme): CSSObject => ({
    ...(weight === 'bold' ? { fontWeight: theme.typography.fontWeightBold } : {}),
    ...(minTapHeight === undefined ? {} : tapHeight(theme, size, minTapHeight, iconOnly)),
  });

/**
 * `inline`: the button takes the sentence's type and sits on its baseline, with
 * no padding and no minimum width, IN PLACE of the size's own styles (a size's
 * padding and height would break the line it sits in). On a phone or a touch
 * screen it takes its own line, as wide as its label and 40px tall
 * (`phoneOrTouchQuery`, the rule `Box` `below` `phoneOrTouch` hides its
 * separator by), and no narrower than `minTapWidth` there.
 */
export const buttonInline = (minTapWidth?: number | BoxPx) => (theme: Theme): CSSObject => ({
  padding: 0,
  minWidth: 0,
  verticalAlign: 'baseline',
  font: 'inherit',
  [phoneOrTouchQuery(theme)]: { display: 'flex', width: 'fit-content', minHeight: rem(theme, INLINE_TAP_HEIGHT), ...(minTapWidth === undefined ? {} : { minWidth: lengthCss(theme, minTapWidth) }) },
});

/** What `buttonShape` reads: the shape props, and the two states that switch them off. */
interface ButtonShape {
  tapSize?: number | BoxPx;
  labelSize?: TextSize;
  /** The `paddingX` prop. */
  sides?: number | BoxPx;
  /** The `paddingY` prop. */
  ends?: number | BoxPx;
  dense?: boolean;
  equalPart?: boolean;
  noWrap?: boolean;
  flex?: number;
  inline?: boolean;
  iconOnly?: boolean;
}

/**
 * `tapSize`: a square of that many design px (or `px(N)`), in place of the size's padding,
 * minimum width and height floor. The `minHeight` is what lets it win over
 * `minTapHeight` and the size's field height, the `width` over `fullWidth`.
 */
const tapSquare = (theme: Theme, tapSize: number | BoxPx): CSSObject => {
  const side = lengthCss(theme, tapSize);
  return { width: side, height: side, minWidth: 0, minHeight: 0, padding: 0 };
};

/** `dense`: the size's inline padding one step down; the height stays the size's. */
export const densePx = (size: string): number => sizeOf(size).paddingHorizontal - DENSE_STEP;

/**
 * The padding `paddingX`, else `dense`, and `paddingY` ask for; `below`'s
 * `dense` too. None on an `inline` or `tapSize` button, and an icon-only one
 * has no inline padding to step down. A side left undefined writes nothing.
 */
export const buttonRoom = (
  theme: Theme,
  size: string,
  { tapSize, inline, iconOnly }: Pick<ButtonShape, 'tapSize' | 'inline' | 'iconOnly'>,
  dense?: boolean,
  sides: number | BoxPx | undefined = dense && !iconOnly ? densePx(size) : undefined,
  ends?: number | BoxPx,
): CSSObject => {
  if (inline || tapSize !== undefined) return {};
  const css = (length: number | BoxPx | undefined) => (length === undefined ? length : lengthCss(theme, length));
  const inlinePad = css(sides);
  const blockPad = css(ends);
  return { paddingLeft: inlinePad, paddingRight: inlinePad, paddingTop: blockPad, paddingBottom: blockPad };
};

/** `equalPart`: the width of its place and nothing of its own, so equal places stay equal. */
const EQUAL_PART: CSSObject = { width: '100%', minWidth: 0, paddingLeft: 0, paddingRight: 0 };

/**
 * `tapSize`, `labelSize`, `paddingX`, `paddingY`, `dense`, `equalPart`, `noWrap` (FUT-9132) and `flex`, over the size's own styles and
 * `buttonEmphasis`: the last entry of the button's `sx`, so each wins where it
 * says it does. With none of them it is empty, and the button is as before.
 */
export const buttonShape =
  (size: string, shape: ButtonShape) =>
  (theme: Theme): CSSObject => ({
    ...(shape.tapSize === undefined || shape.inline ? buttonRoom(theme, size, shape, shape.dense, shape.sides, shape.ends) : tapSquare(theme, shape.tapSize)),
    ...(shape.labelSize === undefined || shape.inline ? {} : { fontSize: rem(theme, textStepOf(shape.labelSize).fontSize) }),
    ...(shape.equalPart && !shape.inline && shape.tapSize === undefined ? EQUAL_PART : {}),
    flex: shape.flex,
    ...(shape.noWrap ? { whiteSpace: 'nowrap' } : {}),
  });

/**
 * The press of a plain MUI button that paints itself, such as an action on a Banner or a toast: the
 * library Button's own (FUT-8233). A filled one takes its ripple under the label, moving the fill away
 * from it; any other keeps its rest colours under a ring.
 */
const plainButtonPress = (theme: Theme, variant: 'solid' | 'outline', { backgroundColor, color }: { backgroundColor: string; color: string }): CSSObject =>
  variant === 'solid'
    ? { ...rippleUnderLabelStyles(), ...pressRippleStyles(theme, variant, color) }
    : quietPressStyles(theme, variant, { backgroundColor, color });

/**
 * The same button's press and its keyboard ring. It goes with `disableFocusRipple`: MUI's focus pulsate is the
 * word's own ink at 30%, for as long as the focus stays.
 */
export const plainButtonStates = (theme: Theme, variant: 'solid' | 'outline', paint: { backgroundColor: string; color: string }): CSSObject => ({
  ...plainButtonPress(theme, variant, paint),
  ...focusRingStyles(theme, variant),
});

/**
 * A MUI `outlined` button that is the action of a state, such as the retry of an ErrorState: its inks
 * ({@link outlinedAction}), its press and its keyboard ring. It goes with `disableFocusRipple` too.
 */
export const outlinedActionStyles = (theme: Theme, role: PaintedRole): CSSObject => {
  const inks = outlinedAction(theme, role, theme.palette.action.hoverOpacity);
  return { ...inks, ...plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: inks.color }) };
};

/** The press of an icon button that has a ring and inks of its own: nothing under the icon, a ring inside its edge. */
export const plainIconPress = (theme: Theme): CSSObject => plainButtonPress(theme, 'outline', { backgroundColor: 'transparent', color: 'inherit' });
