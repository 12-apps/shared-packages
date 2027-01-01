import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { SoftGroundName } from './Button.base';
import { glowOnGround, GROUND_SIGNAL, isGround, paintOnGround, readsGround, unmeasuredColor, type Grounded, type GroundedPaint } from './Button.ground';
import { heldFocusRing } from './Button.held';
import { QUIET_PRESS } from './Button.ripple';
import { GLOW_BRIGHTNESS } from './Button.styles';
import { buttonInk, type ColorPalette, glassLine, offStyles } from './Button.variants';
import { BUTTON_WASH_ALPHA, GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED } from './Button.metrics';
import { resolveContrast } from '../../../tokens/contrast.core';
import { layerOf } from '../../../tokens/control-ink';
import { fieldEdge } from '../../../tokens/field-edge';
import { absoluteInk } from '../../../tokens/ink';
import { softSignal } from '../../../tokens/surfaces';

/** The soft ground as the web `Box` paints it: the host's `uiSoftSignal` over the default mix. */
export const groundColor = (theme: Theme, ground: SoftGroundName): string => softSignal(theme, GROUND_SIGNAL[ground]);

/** MUI's own opacity of a full ripple: the press's tint is divided by it, so one press lays one wash. */
const RIPPLE_OPACITY = 0.3;

/** The field border walks from the ground it is on: none where that cannot be measured, and the button keeps its own. */
const neutralEdge = (theme: Theme, ground: string): string | undefined => (isGround(ground) ? fieldEdge(theme, ground) : undefined);

/**
 * What the variant paints before the ground is known: its own ink, its wash,
 * its press and (an outline) its edges. `null` where `ground` changes nothing.
 */
function groundedParts(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, named: SoftGroundName | undefined): Grounded | null {
  if (named === undefined || !readsGround(variant)) return null;
  const ink = buttonInk(theme, variant, palette, color);
  if (ink === undefined) return null;
  const ground = groundColor(theme, named);
  const pressAlpha = BUTTON_WASH_ALPHA;
  if (variant === 'outline') {
    const neutral = color === 'neutral';
    return {
      ground,
      ink,
      litAlpha: BUTTON_WASH_ALPHA,
      pressAlpha,
      edge: neutral ? neutralEdge(theme, ground) : palette.main,
      litEdge: neutral ? theme.palette.text.secondary : palette.dark,
    };
  }
  if (variant === 'glass') {
    // Its press is in the button's colour: more paper over the ground would not be seen.
    const { paper } = theme.palette.background;
    const [edge, litEdge] = [GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED].map((share) => glassLine(theme, layerOf(paper, share)));
    return { ground, ink, edge, litEdge, tint: paper, restAlpha: GLASS_BACKGROUND_ALPHA, litAlpha: GLASS_BACKGROUND_ALPHA_PRESSED, pressTint: palette.main, pressAlpha };
  }
  return { ground, ink, tint: palette.main, litAlpha: BUTTON_WASH_ALPHA, pressAlpha };
}

/** The colour that keeps this button from being held on its `ground`, for {@link useUnmeasuredGroundWarning}. */
export function unmeasuredOnGround(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: SoftGroundName | undefined): string | undefined {
  const parts = groundedParts(theme, variant, palette, color, ground);
  return parts === null ? undefined : unmeasuredColor(parts);
}

/** The inks and edges of this button on `ground`, or `null` where the ground changes nothing or cannot be measured. */
export function groundedPaint(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: SoftGroundName | undefined): GroundedPaint | null {
  const parts = groundedParts(theme, variant, palette, color, ground);
  return parts === null || unmeasuredColor(parts) !== undefined ? null : paintOnGround(parts, absoluteInk(theme), resolveContrast(theme.contrast));
}

const edgeOf = (edge: string | undefined): CSSObject => (edge === undefined ? {} : { borderColor: edge });

/**
 * The rest, hover and press of a button on a soft ground, over the variant's
 * own. The hover is drawn only where a pointer hovers: a touch screen keeps
 * `:hover` on the last button pressed, which would leave it washed, so there
 * the rest look is restated. A `text` button's `active` ground is the wash,
 * so its ink is the hovered one, and it is restated under that touch `:hover`,
 * which would win over it. The press is MUI's ripple laid as one more wash,
 * where MUI's own is the label's ink at 30%, more than a held label can bear.
 */
export function buttonGroundStyles(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: SoftGroundName | undefined): CSSObject {
  const paint = groundedPaint(theme, variant, palette, color, ground);
  if (paint === null) return {};
  const glass = variant === 'glass';
  const restFill = glass ? layerOf(paint.tint, GLASS_BACKGROUND_ALPHA) : 'transparent';
  const litFill = layerOf(paint.tint, glass ? GLASS_BACKGROUND_ALPHA_PRESSED : BUTTON_WASH_ALPHA);
  const active = variant === 'text' ? { backgroundColor: litFill, color: paint.litInk } : undefined;
  return {
    color: paint.ink,
    ...edgeOf(paint.edge),
    ...(active === undefined ? {} : { '&.active': active }),
    // The ground is known, so the press is a wash the label was held on, in place of the ring.
    [QUIET_PRESS]: {},
    '& .MuiTouchRipple-ripple': { color: layerOf(paint.pressTint, BUTTON_WASH_ALPHA / RIPPLE_OPACITY) },
    '@media (hover: hover)': { '&:hover': { backgroundColor: litFill, color: paint.litInk, ...edgeOf(paint.litEdge) } },
    '@media (hover: none)': {
      '&:hover': { backgroundColor: restFill, color: paint.ink, ...edgeOf(paint.edge) },
      ...(active === undefined ? {} : { '&.active:hover': active }),
    },
  };
}

/**
 * The keyboard ring of a button on a soft ground: the same two-tone ring, its
 * halo in the ground's colour, where the paper's would draw a pale band on the
 * tint. Spread LAST, over the held and the busy ring.
 */
export function buttonGroundRing(theme: Theme, variant: string | undefined, ground: SoftGroundName | undefined): CSSObject {
  if (ground === undefined || !readsGround(variant)) return {};
  return heldFocusRing(theme, groundColor(theme, ground));
}

/** The glow of a grounded button: the look (`GLOW_BRIGHTNESS`), measured with the paint held on the ground instead of the page's. */
function groundedGlow(own: CSSObject, paint: GroundedPaint | null): CSSObject {
  if (paint === null || own.filter === undefined) return {};
  const lit = (look: number): string => `brightness(${glowOnGround(look, paint)})`;
  return { filter: lit(GLOW_BRIGHTNESS.rest), '&:hover': { ...(own['&:hover'] as CSSObject), filter: lit(GLOW_BRIGHTNESS.hover) } };
}

/**
 * A whole button's styles held on a soft ground: over the button's `own`, under
 * the progress, held and busy looks (`over`). The ring alone comes after those:
 * its halo is the ground's, over theirs.
 */
export const groundedStyles = (theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: SoftGroundName) => (own: CSSObject, over: CSSObject): CSSObject => ({
  ...own,
  ...buttonGroundStyles(theme, variant, palette, color, ground),
  ...('&.Mui-disabled' in own ? { '&.Mui-disabled': offStyles(theme, variant, palette, color, groundColor(theme, ground)) } : {}),
  ...groundedGlow(own, groundedPaint(theme, variant, palette, color, ground)),
  ...over,
  ...buttonGroundRing(theme, variant, ground),
});
