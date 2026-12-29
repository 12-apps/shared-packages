import type { AlertVariant } from './Alert.base';
import { alpha, blend, darken, getContrastRatio, lighten } from '../../../tokens/color';
import { ABSOLUTE_INK, NEUTRAL_RAMP } from '../../../tokens/ink.core';
import { contrastText, type UiGreyStep, type UiTheme } from '../../../tokens/theme';

import { raisedEdgeColor } from '../../../utils/raised-paper.core';
import { deriveGradient, gradientBasis } from './Alert.gradient.core';

/**
 * THE NUMBERS BOTH `Alert` RENDERERS DRAW WITH.
 *
 * `Alert.styles.tsx` / `Alert.tsx` (MUI) and `Alert.native.tsx` (React
 * Native) read this one table. Spacing is in SPACING UNITS where the web
 * writes `theme.spacing(n)`; durations are ms (the web turns them into `s`
 * through {@link seconds} so its emitted CSS is byte-for-byte what it was);
 * everything else is px, a ratio or an alpha. The hover, active and focus
 * numbers are here too although only the DOM can honour them — a number the
 * web draws with belongs in the table whether or not native can reach it.
 */

/** The root: 12px corners, 14px 16px of padding, one 300ms curve for everything. */
export const ALERT_RADIUS_UNITS = 1.5;
export const ALERT_PADDING_UNITS = { vertical: 1.75, horizontal: 2 } as const;
export const ALERT_TRANSITION_MS = 300;
export const ALERT_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** Mount: the web's `fadeInScale` keyframes, and the native icon's one turn (the web icon stays still). */
export const FADE_IN = { ms: 300, scale: 0.95, lift: 10 } as const;
export const ICON_SPIN = { ms: 600, from: 0.8, mid: 1.1 } as const;
/** Dismiss: MUI `Collapse` runs 300ms; `onClose` fires 200ms in. */
export const COLLAPSE_MS = 300;
export const CLOSE_DELAY_MS = 200;

/** The message column: 8px between title, description and children; 0.95rem body on 1.5. */
export const MESSAGE_GAP_UNITS = 1;
export const MESSAGE_FONT_SIZE = 15.2;
export const MESSAGE_LINE_HEIGHT = 1.5;
/** A control inside the message gets an edge: 4px above, a hairline at 0.45 of the hue. */
export const MESSAGE_BUTTON = { marginTopUnits: 0.5, borderAlpha: 0.45 } as const;

/** The title: 1.05rem at 600; MUI's `AlertTitle` lifts it 2px; 4px below it when a description follows. */
export const TITLE = { fontSize: 16.8, fontWeight: 600, marginTop: -2, marginBottomUnits: 0.5 } as const;
/** The description: 0.925rem, slightly faded. */
export const DESCRIPTION = { fontSize: 14.8, opacity: 0.9 } as const;

/** The icon on the title's line (`iconPlacement: 'title'`): 10px from the title, centred on its first line (1.5). */
export const TITLE_ICON = { gapUnits: 1.25, lineHeight: 1.5 } as const;
/** The icon slot: MUI's 22px glyph at 0.9, 14px from the words, 2px down (MUI's 7px stays below). */
export const ICON_SLOT = { size: 22, opacity: 0.9, marginRightUnits: 1.75, paddingTopUnits: 0.25, paddingBottom: 7 } as const;
/** The action slot: MUI's `4px 0 0 16px` with the 16px ours, pushed right, 8px into the padding. */
export const ACTION_SLOT = { paddingLeftUnits: 2, paddingTop: 4, marginRight: -8 } as const;
/** The close button: MUI's small `IconButton` (5px padding, 18px glyph) at 0.7. */
export const CLOSE_BUTTON = { padding: 5, iconSize: 18, opacity: 0.7, washAlpha: 0.1 } as const;

/**
 * A semantic Alert's surface and ink: an OPAQUE tint of the hue with a dark
 * ink of the same hue — MUI's own `standard` recipe, at its ratios. See
 * `semanticSurface` in `Alert.styles.tsx` for why not `alpha(main, 0.1)`.
 */
export const SEMANTIC_SURFACE = { tint: { light: 0.9, dark: 0.8 }, ink: 0.6, borderAlpha: 0.35 } as const;
/** `glass`: 85% paper under a 20px blur, a 0.4 divider hairline. */
export const GLASS = { backgroundAlpha: 0.85, borderAlpha: 0.4, blur: 20, saturatePercent: 180 } as const;
/**
 * `gradient`: on the web the hue's light and dark ends, each moved toward white
 * (light mode) or black (dark mode) only as far as the mode's ink needs
 * (`Alert.gradient.ts`; native paints the first derived end only, see
 * `gradientSurface`; FUT-4516), at 0.9 along 135°, a 0.2 white shimmer that crosses the alert's own
 * width every 3s (from one alert-width to its left to one to its right, at any
 * width; FUT-4874) and is off under `prefers-reduced-motion`.
 *
 * It carries no hover of its own, and that is load-bearing rather than an
 * omission. `alertVariantStyles` is spread AFTER the root's `'&:hover'` in the
 * same object literal, so a second `'&:hover'` key does not merge with it — it
 * REPLACES it. While this variant had one, `gradient` was the only alert that
 * brightened on hover while every other variant darkened, and the only one to
 * lose the shimmer reveal the root's hover performs.
 */
export const GRADIENT = {
  angleDeg: 135,
  stopAlpha: 0.9,
  shimmerAlpha: 0.2,
  shimmerMs: 3000,
} as const;

/** Emphasis: the glow's shadow and brightness, the pulse's wash. */
export const GLOW = { blur: 20, spread: 5, alpha: 0.3, brightness: 1.05 } as const;
export const PULSE = { alpha: 0.2, ms: 2000, spread: 10 } as const;

/**
 * Pointer states — DOM only, kept so the web derives them.
 *
 * HOVER and ACTIVE carry NO geometry, and that is the point rather than an
 * omission. They used to lift the card 3px, scale it 1.01, grow a 20px shadow
 * and spin the icon 10deg at 1.15 — four things moving at once on a surface
 * that is not a control, which made a page of alerts twitch under the pointer.
 *
 * Both are a TINT now: a flat inset layer over the surface. Two mechanisms
 * came before it and each failed on a case the next had to fix. Dropping the
 * element's `opacity` composites toward the PAGE, so it inverted the hover on
 * a light tint (L* 95.0 idle, 89.1 hovered, 91.1 pressed) and vanished on a
 * dark one. A `filter: brightness()` fixed the direction but is MULTIPLICATIVE,
 * so it moved a near-black `glass` by four counts (ΔE76 1.71, under the JND)
 * and Banner's 10%-alpha wash by ΔE76 0.44. A layer is additive: it reads the
 * same on an opaque tint, a translucent wash and a gradient.
 *
 * Painting above the background and below the content keeps the layer off the
 * INK, but not off the ink's CONTRAST: the layer moves the surface toward the
 * mode's absolute, which is the side the ink is on, so the two close in. That
 * is what {@link POINTER_INK_STEP} answers (FUT-4506).
 */
export const HOVER = { tintAlpha: 0.06 } as const;

/**
 * The press: a 20% tint LAYER, eased back fast.
 *
 * The layer is the point. The first attempt dropped the whole element's
 * opacity, which composites toward the PAGE and so behaves differently on
 * every surface it is asked about. Measured: over a light page it made a light
 * tint LIGHTER (L* 95.0 idle, 89.1 hovered, 91.1 pressed), so pushing the
 * surface looked like the pointer leaving; over a dark page it landed back on
 * the idle surface (ΔE76 0.82 on `glass`); on `gradient` it washed white body
 * copy to 2.31:1, under AA; and it diluted the ink during a text-selection
 * drag. A `brightness()` step instead of it fixed the direction but not the
 * reach — a multiplier does nothing to a near-black `glass` in dark mode
 * (ΔE76 1.71) and nothing to Banner's 10%-alpha wash (ΔE76 0.44), because it
 * scales only what the element already paints.
 *
 * An inset shadow at 100vmax is a flat tint over the whole surface: ADDITIVE,
 * so it reads the same on an opaque tint, a translucent wash and a gradient;
 * painted above the background and below the content, so it never dims the
 * ink itself; and animatable, which `background-image` is not. It DOES dim the
 * ink's contrast, because it darkens a light surface toward a dark ink (and
 * lightens a dark one toward a light ink) — on Alert and Banner,
 * {@link POINTER_INK_STEP} is the other half of the press.
 *
 * `ms` is 250 and not the 1000 first asked for, and the reason is that ONE
 * property carries both states. CSS runs a transition from the DESTINATION
 * state's declaration, and entering hover and releasing a press share that
 * destination — so they cannot have different durations without a second
 * animatable property, and both free pseudo-elements are already spent on the
 * `gradient` shimmer and the `pulse` wash. At 1000ms the hover inherited the
 * second: crossing an alert in 300ms peaked at a ≈ 0.024, under the JND, and
 * for ~360ms the alert you had just LEFT was darker than the one under the
 * pointer. A fast press-return is the smaller loss, and it is the call the
 * product owner made when shown both.
 */
export const ACTIVE = { tintAlpha: 0.2, ms: 250 } as const;

/**
 * How far the MESSAGE ink — title, description and children — steps toward the
 * absolute on its own side while the alert is hovered or pressed (FUT-4506,
 * option C).
 *
 * The tint layer above moves the surface toward the mode's absolute — black in
 * light mode, white in dark — which is the side the ink sits on, so every
 * pointer state CLOSED the gap the ink is read across. Measured on a host pane
 * whose summary sat at 4.71:1 idle: 4.22 hovered, 3.17 pressed in light mode,
 * and down to 2.68 pressed in dark. The title, at 16.8px/600, is not WCAG
 * "large" text, so it is held to 4.5:1 as well.
 *
 * The answer keeps the layer (the pointer still gets its feedback) and moves
 * the ink FURTHER the same way, so the gap re-opens. The amounts are the
 * prototype's measured steps on that host pane, the worst case in reach: they
 * hold the 0.9 summary at 4.75–6.07:1 there, and at 6.38:1 or more on this
 * package's default palette in both modes. White needs the bigger step because
 * a light ink has less room above it than a dark ink has below it, and dark
 * mode's pressed step needs at least 0.55.
 *
 * Keyed by the absolute the ink moves TOWARD, which is the mode's: black in
 * light mode, white in dark. The web applies the step as `color-mix()` over
 * `currentColor`, so its AMOUNT lands on whatever ink is actually painted — a
 * host's repaint of a semantic or `glass` alert included. Its DIRECTION is the
 * mode's, which is only safe where the surface tracks the mode: `gradient`
 * does since FUT-4516 (dark ink over a light sweep, white over a deep one), so
 * it steps like every other variant (`inkAbsolute` in `Alert.ink.ts`). DOM
 * only; native has no pointer
 * states. `Banner` paints the same tint and steps its words by this same table
 * (FUT-4519).
 */
export const POINTER_INK_STEP = {
  hover: { black: 0.15, white: 0.2 },
  press: { black: 0.35, white: 0.6 },
} as const;

/**
 * Both pointer states as a host reads them: the tint layer's alpha and the ink
 * step, per absolute. Exported (as `ALERT_POINTER_STATES`) so a theme that
 * repaints the alert's pane and ink can assert its own tones still clear 4.5:1
 * hovered and pressed, against the numbers the package actually draws with.
 */
export const POINTER_STATES = {
  hover: { tintAlpha: HOVER.tintAlpha, inkStep: POINTER_INK_STEP.hover },
  press: { tintAlpha: ACTIVE.tintAlpha, inkStep: POINTER_INK_STEP.press },
} as const;

/** What the gradient's derivation judges with (`Alert.gradient.core.ts`), shared by the web and native. */
export const GRADIENT_MODEL = {
  stopAlpha: GRADIENT.stopAlpha,
  shimmerAlpha: GRADIENT.shimmerAlpha,
  descriptionOpacity: DESCRIPTION.opacity,
  states: POINTER_STATES,
} as const;

export const FOCUS = { ringWidth: 2, ringAlpha: 1, offset: 2 } as const;

/** `neutral` has no palette slot; the web has always drawn it from three greys. */
export const NEUTRAL_GREY: Record<'main' | 'light' | 'dark', UiGreyStep> = { main: 500, light: 300, dark: 700 };

/** A duration as the CSS the web has always emitted: `2000` → `2s`, `300` → `0.3s`. */
export const seconds = (ms: number): string => `${ms / 1000}s`;

/** The palette shape the web's `getColorFromTheme` returns — a main plus optional shades. */
export interface AlertPalette {
  main: string;
  light?: string;
  dark?: string;
}

/**
 * The renderer-free twin of the web's `getColorFromTheme`: a variant or
 * colour name to its palette, `neutral` from the greys, anything unknown
 * (`glass`, `gradient`) to `info`.
 */
export function alertPalette(theme: UiTheme, key: string | undefined): AlertPalette {
  switch (key) {
    case 'info':
    case 'success':
    case 'warning':
    case 'danger':
    case 'primary':
    case 'secondary':
      return theme.palette[key];
    case 'neutral':
      return {
        main: NEUTRAL_RAMP[NEUTRAL_GREY.main],
        light: NEUTRAL_RAMP[NEUTRAL_GREY.light],
        dark: NEUTRAL_RAMP[NEUTRAL_GREY.dark],
      };
    default:
      return theme.palette.info;
  }
}

/** What a variant paints: its fill, its ink, its hairline if any, and the colour of its glyph. */
export interface AlertSurface {
  backgroundColor: string;
  color: string;
  borderColor?: string;
  iconColor: string;
}

export const SEMANTIC_VARIANTS: ReadonlySet<AlertVariant> = new Set(['info', 'success', 'warning', 'danger']);

/** How far one try strengthens the hairline. */
const EDGE_STEP = 0.05;

/**
 * The hairline's alpha over `fill`. On a dark paper the fill is almost the
 * paper's own colour, so the hairline is the box: it is made as strong as the
 * box read on the lighter paper MUI used to paint a dialog in (FUT-7379). On a
 * paper that cannot be measured (a CSS variable) it keeps its usual strength.
 */
export function semanticEdgeAlpha(main: string, fill: string, paper: string): number {
  const { borderAlpha } = SEMANTIC_SURFACE;
  try {
    const washed = raisedEdgeColor(paper, 24);
    const edgeAt = (strength: number): string => blend(fill, main, strength);
    const target = Math.max(getContrastRatio(fill, washed), getContrastRatio(edgeAt(borderAlpha), washed));
    let strength: number = borderAlpha;
    while (strength < 1 && getContrastRatio(edgeAt(strength), paper) < target) strength += EDGE_STEP;
    return Math.min(1, Number(strength.toFixed(2)));
  } catch {
    return borderAlpha;
  }
}

/** The opaque tint and same-hue ink, inverted for dark mode; the hairline is an alpha of the hue. */
export function semanticSurface(theme: UiTheme, palette: AlertPalette): AlertSurface {
  const dark = theme.mode === 'dark';
  const fill = dark ? darken(palette.main, SEMANTIC_SURFACE.tint.dark) : lighten(palette.main, SEMANTIC_SURFACE.tint.light);
  const edge = dark ? semanticEdgeAlpha(palette.main, fill, theme.palette.background.paper) : SEMANTIC_SURFACE.borderAlpha;
  return {
    backgroundColor: fill,
    color: dark ? lighten(palette.main, SEMANTIC_SURFACE.ink) : darken(palette.main, SEMANTIC_SURFACE.ink),
    borderColor: alpha(palette.main, edge),
    iconColor: palette.main,
  };
}

export function glassSurface(theme: UiTheme): AlertSurface {
  return {
    backgroundColor: alpha(theme.palette.background.paper, GLASS.backgroundAlpha),
    color: theme.palette.text.primary,
    borderColor: alpha(theme.palette.divider, GLASS.borderAlpha),
    iconColor: theme.palette.primary.main,
  };
}

/** The gradient's two stops; a renderer with no gradient fill paints `from`. */
export function gradientStops(palette: AlertPalette): { from: string; to: string } {
  return {
    from: alpha(palette.light || palette.main, GRADIENT.stopAlpha),
    to: alpha(palette.dark || palette.main, GRADIENT.stopAlpha),
  };
}

/**
 * The gradient as a renderer with no gradient fill and no pointer paints it: the
 * derived first end at its alpha under the mode's ink (FUT-4516), from the same
 * arithmetic as the web (`Alert.gradient.core.ts`). The ends are judged with the
 * web's shimmer and tint, which native does not draw — a stricter bar than
 * native needs, so one derivation serves both. Native has no hover or press on
 * the alert itself (only its close button presses), so rest is its only state.
 * Without a theme it paints the hue's `light` end under `contrastText`, as
 * before.
 */
export function gradientSurface(palette: AlertPalette, theme?: UiTheme): AlertSurface {
  if (theme === undefined) {
    const ink = contrastText(palette.main);
    return { backgroundColor: gradientStops(palette).from, color: ink, iconColor: ink };
  }
  const { ink, from } = deriveGradient(
    gradientBasis(theme.mode, {
      paper: theme.palette.background.paper,
      textPrimary: theme.palette.text.primary,
      white: ABSOLUTE_INK.white,
      black: ABSOLUTE_INK.black,
    }),
    GRADIENT_MODEL,
    palette.light || palette.main,
    palette.dark || palette.main,
  );
  return { backgroundColor: alpha(from, GRADIENT.stopAlpha), color: ink, iconColor: ink };
}

/** The surface for a variant, `glass` and `gradient` included. */
export function alertSurface(theme: UiTheme, variant: AlertVariant, palette: AlertPalette): AlertSurface {
  if (variant === 'glass') return glassSurface(theme);
  if (variant === 'gradient') return gradientSurface(palette, theme);
  return semanticSurface(theme, palette);
}
