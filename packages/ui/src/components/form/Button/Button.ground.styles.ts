import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { ButtonGround } from './Button.base';
import { GROUND_SIGNAL, paintOnGround, readsGround, type Grounded, type GroundedPaint } from './Button.ground';
import { heldFocusRing } from './Button.held';
import { buttonInk, type ColorPalette } from './Button.variants';
import { BUTTON_WASH_ALPHA, GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED } from './Button.metrics';
import { fieldEdge } from '../../../tokens/field-edge';
import { absoluteInk } from '../../../tokens/ink';
import { softSignal } from '../../../tokens/surfaces';

/** The soft ground as the web `Box` paints it: the host's `uiSoftSignal` over the default mix. */
export const groundColor = (theme: Theme, ground: ButtonGround): string => softSignal(theme, GROUND_SIGNAL[ground]);

/** What the variant paints before the ground is known: its own ink, its wash and (an outline) its edges. */
function groundedParts(theme: Theme, variant: string, palette: ColorPalette, color: string, ground: string): Grounded | null {
  const ink = buttonInk(theme, variant, palette, color);
  if (ink === undefined) return null;
  if (variant === 'outline') {
    const neutral = color === 'neutral';
    return {
      ground,
      ink,
      litAlpha: BUTTON_WASH_ALPHA,
      edge: neutral ? fieldEdge(theme, ground) : palette.main,
      litEdge: neutral ? theme.palette.text.secondary : palette.dark,
    };
  }
  if (variant === 'glass') {
    return { ground, ink, tint: theme.palette.background.paper, restAlpha: GLASS_BACKGROUND_ALPHA, litAlpha: GLASS_BACKGROUND_ALPHA_PRESSED };
  }
  return { ground, ink, tint: palette.main, litAlpha: BUTTON_WASH_ALPHA };
}

/** The inks and edges of this button on `ground`, or `null` where the ground changes nothing or cannot be read. */
export function groundedPaint(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: ButtonGround | undefined): GroundedPaint | null {
  if (ground === undefined || variant === undefined || !readsGround(variant)) return null;
  try {
    const parts = groundedParts(theme, variant, palette, color, groundColor(theme, ground));
    return parts === null ? null : paintOnGround(parts, absoluteInk(theme));
  } catch {
    return null;
  }
}

const edgeOf = (edge: string | undefined): CSSObject => (edge === undefined ? {} : { borderColor: edge });

/**
 * The rest and hover of a button on a soft ground, over the variant's own.
 * The hover is drawn only where a pointer hovers: a touch screen keeps
 * `:hover` on the last button pressed, which would leave it washed, so there
 * the rest look is restated. A `text` button's `active` ground is the wash,
 * so its ink is the hovered one.
 */
export function buttonGroundStyles(theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground: ButtonGround | undefined): CSSObject {
  const paint = groundedPaint(theme, variant, palette, color, ground);
  if (paint === null) return {};
  const glass = variant === 'glass';
  const restFill = glass ? alpha(paint.tint, GLASS_BACKGROUND_ALPHA) : 'transparent';
  const litFill = alpha(paint.tint, glass ? GLASS_BACKGROUND_ALPHA_PRESSED : BUTTON_WASH_ALPHA);
  return {
    color: paint.ink,
    ...edgeOf(paint.edge),
    ...(variant === 'text' ? { '&.active': { backgroundColor: litFill, color: paint.litInk } } : {}),
    '@media (hover: hover)': { '&:hover': { backgroundColor: litFill, color: paint.litInk, ...edgeOf(paint.litEdge) } },
    '@media (hover: none)': { '&:hover': { backgroundColor: restFill, color: paint.ink, ...edgeOf(paint.edge) } },
  };
}

/**
 * The keyboard ring of a button on a soft ground: the same two-tone ring, its
 * halo in the ground's colour, where the paper's would draw a pale band on the
 * tint. Spread LAST, over the held and the busy ring. A variant that draws no
 * ring of its own (`glass`) draws none here.
 */
export function buttonGroundRing(theme: Theme, variant: string | undefined, ground: ButtonGround | undefined): CSSObject {
  if (ground === undefined || variant === 'glass' || !readsGround(variant)) return {};
  return heldFocusRing(theme, groundColor(theme, ground));
}
