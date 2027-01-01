import type { AlertVariant } from './Alert.base';
import { NEUTRAL_RAMP } from '../../../tokens/absolute-ink.core';
import { NOTICE } from '../../../tokens/notice';
import type { UiGreyStep, UiTheme } from '../../../tokens/theme';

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
/** `dense`: 12px above and below; the icon slot then has no padding of its own. */
export const ALERT_DENSE_PADDING_UNITS = 1.5;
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
/** A control inside the message gets an edge: 4px above, a hairline of the hue (`Notice.line`). */
export const MESSAGE_BUTTON = { marginTopUnits: 0.5 } as const;

/** The title: 1.05rem at 600; MUI's `AlertTitle` lifts it 2px; 4px below it when a description follows. */
export const TITLE = { fontSize: 16.8, fontWeight: 600, marginTop: -2, marginBottomUnits: 0.5 } as const;
/** The description: 0.925rem, in the quieter ink (`NoticeInks.quiet`). */
export const DESCRIPTION = { fontSize: 14.8 } as const;

/** The icon on the title's line (`iconPlacement: 'title'`): 10px from the title, centred on its first line (1.5). */
export const TITLE_ICON = { gapUnits: 1.25, lineHeight: 1.5 } as const;
/** The icon slot: MUI's 22px glyph, 14px from the words, 2px down (MUI's 7px stays below). */
export const ICON_SLOT = { size: 22, marginRightUnits: 1.75, paddingTopUnits: 0.25, paddingBottom: 7 } as const;
/** The action slot: MUI's `4px 0 0 16px` with the 16px ours, pushed right, 8px into the padding. */
export const ACTION_SLOT = { paddingLeftUnits: 2, paddingTop: 4, marginRight: -8 } as const;
/** The close button: MUI's small `IconButton` (5px padding, 18px glyph). */
export const CLOSE_BUTTON = { padding: 5, iconSize: 18 } as const;

/** `glass`: a paper pane under a 20px blur. */
export const GLASS = { blur: 20, saturatePercent: 180 } as const;

/**
 * `gradient`: on the web the hue's light and dark ends, each moved toward white
 * (light mode) or black (dark mode) only as far as the mode's ink needs
 * (`tokens/notice-gradient.ts`; native paints the first derived end only;
 * FUT-4516), along 135°, a 0.2 white shimmer that crosses the alert's own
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
  shimmerMs: 3000,
} as const;

/** Emphasis: the glow's shadow, the pulse's clock. Their colours are the notice's. */
export const GLOW = { blur: 20, spread: 5 } as const;
export const PULSE = { ms: 2000, spread: 10 } as const;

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
 * is what each state's own ink answers (`Notice.inks`; FUT-4506, FUT-8233).
 */
export const HOVER = { tintAlpha: NOTICE.hover } as const;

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
 * lightens a dark one toward a light ink): the pressed ink of `Notice.inks` is
 * the other half of the press.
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
export const ACTIVE = { tintAlpha: NOTICE.press, ms: 250 } as const;

/**
 * Both pointer states as a host reads them: the tint layer's alpha, and how far
 * the gradient's ink may step there. Exported as `ALERT_POINTER_STATES`.
 */
export { POINTER_STATES } from '../../../tokens/notice';

export const FOCUS = { ringWidth: 2, offset: 2 } as const;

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

/** The variants painted in a tint of their own hue. */
export const SEMANTIC_VARIANTS: ReadonlySet<AlertVariant> = new Set(['info', 'success', 'warning', 'danger']);
