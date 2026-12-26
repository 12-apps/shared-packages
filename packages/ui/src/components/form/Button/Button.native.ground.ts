import type { ButtonGround, ButtonVariant } from './Button.base';
import { paintOnGround, readsGround, type Grounded } from './Button.ground';
import { BUTTON_WASH_ALPHA, GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED } from './Button.metrics';
import { background } from '../../layout/Box/box-colors';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** The three parts of a native button's paint this file reads and rewrites: its colours only. */
interface GroundablePaint {
  container: { borderColor?: unknown };
  pressed: { borderColor?: unknown };
  label: { color?: unknown };
}

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** What the variant paints before the ground is known, read from the paint `paintFor` chose. */
function groundedParts(theme: UiTheme, variant: ButtonVariant, neutral: boolean, palette: UiPaletteColor, paint: GroundablePaint, ground: string): Grounded | null {
  const ink = text(paint.label.color);
  if (ink === undefined) return null;
  if (variant === 'glass') {
    return { ground, ink, tint: theme.palette.background.paper, restAlpha: GLASS_BACKGROUND_ALPHA, litAlpha: GLASS_BACKGROUND_ALPHA_PRESSED };
  }
  const washed: Grounded = { ground, ink, tint: neutral && variant === 'outline' ? theme.palette.text.primary : palette.main, litAlpha: BUTTON_WASH_ALPHA };
  if (variant !== 'outline') return washed;
  return {
    ...washed,
    edge: neutral ? resolveFieldEdge(theme.palette.divider, ground) : text(paint.container.borderColor),
    litEdge: text(paint.pressed.borderColor),
  };
}

/**
 * A native button's paint on a soft ground (FUT-7256), as the web's
 * `buttonGroundStyles`. There is no hover, and the label cannot change while
 * a finger is down, so it takes the one ink that holds 4.5:1 on the ground
 * AND on the pressed wash; an outline's edge holds 3:1 at rest and pressed.
 * The ground is `Box`'s native one (no host override reaches native). A
 * `solid` or `gradient` button, and a ground the tokens cannot read, return
 * the paint as it was.
 */
export function paintOnSoftGround<P extends GroundablePaint>(
  theme: UiTheme,
  variant: ButtonVariant,
  neutral: boolean,
  palette: UiPaletteColor,
  paint: P,
  ground: ButtonGround | undefined,
): P {
  if (ground === undefined || !readsGround(variant)) return paint;
  try {
    const parts = groundedParts(theme, variant, neutral, palette, paint, background(theme, ground));
    if (parts === null) return paint;
    const held = paintOnGround(parts, ABSOLUTE_INK);
    return {
      ...paint,
      container: { ...paint.container, ...(held.edge === undefined ? null : { borderColor: held.edge }) },
      pressed: { ...paint.pressed, ...(held.litEdge === undefined ? null : { borderColor: held.litEdge }) },
      label: { ...paint.label, color: held.steadyInk },
    };
  } catch {
    return paint;
  }
}
