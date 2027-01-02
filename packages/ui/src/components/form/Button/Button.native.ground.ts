import type { ButtonVariant, SoftGroundName } from './Button.base';
import { isGround, paintOnGround, readsGround, unmeasuredColor, type Grounded } from './Button.ground';
import { BUTTON_WASH_ALPHA, GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED } from './Button.metrics';
import type { GroundablePaint } from './Button.types.native';
import { background } from '../../layout/Box/box-colors';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { resolveContrast } from '../../../tokens/contrast.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** The ground a button of `variant` stands on; none for one with a fill of its own, which reads on that. */
export const groundUnder = (theme: UiTheme, variant: ButtonVariant, name: SoftGroundName): string | undefined =>
  readsGround(variant) ? background(theme, name) : undefined;

/** What the variant paints before the ground is known, read from the paint `paintFor` chose. `null` where `ground` changes nothing. */
function groundedParts(theme: UiTheme, variant: ButtonVariant, neutral: boolean, palette: UiPaletteColor, paint: GroundablePaint, named: SoftGroundName | undefined): Grounded | null {
  if (named === undefined || !readsGround(variant)) return null;
  const ink = text(paint.label.color);
  if (ink === undefined) return null;
  const ground = background(theme, named);
  const edges = { edge: text(paint.container.borderColor), litEdge: text(paint.pressed.borderColor) };
  if (variant === 'glass') {
    return { ground, ink, ...edges, tint: theme.palette.background.paper, restAlpha: GLASS_BACKGROUND_ALPHA, litAlpha: GLASS_BACKGROUND_ALPHA_PRESSED };
  }
  const washed: Grounded = { ground, ink, tint: neutral && variant === 'outline' ? theme.palette.text.primary : palette.main, litAlpha: BUTTON_WASH_ALPHA };
  if (variant !== 'outline') return washed;
  return {
    ...washed,
    ...edges,
    ...(neutral && isGround(ground) ? { edge: resolveFieldEdge(theme.palette.divider, ground) } : null),
  };
}

/** The colour that keeps this button from being held on its `ground`, for `useUnmeasuredGroundWarning`. */
export function unmeasuredOnSoftGround(theme: UiTheme, variant: ButtonVariant, neutral: boolean, palette: UiPaletteColor, paint: GroundablePaint, ground: SoftGroundName | undefined): string | undefined {
  const parts = groundedParts(theme, variant, neutral, palette, paint, ground);
  return parts === null ? undefined : unmeasuredColor(parts);
}

/**
 * A native button's paint on a soft ground (FUT-7256), as the web's
 * `buttonGroundStyles`. There is no hover, and the label cannot change while
 * a finger is down, so it takes the one ink that reads on the ground
 * AND on the pressed wash; an outline's edge is held at rest and pressed.
 * The ground is `Box`'s native one (no host override reaches native). A
 * `solid` or `gradient` button, and a ground that cannot be measured, return
 * the paint as it was.
 */
export function paintOnSoftGround<P extends GroundablePaint>(
  theme: UiTheme,
  variant: ButtonVariant,
  neutral: boolean,
  palette: UiPaletteColor,
  paint: P,
  ground: SoftGroundName | undefined,
): P {
  const parts = groundedParts(theme, variant, neutral, palette, paint, ground);
  if (parts === null || unmeasuredColor(parts) !== undefined) return paint;
  const held = paintOnGround(parts, ABSOLUTE_INK, resolveContrast(theme.contrast));
  return {
    ...paint,
    container: { ...paint.container, ...(held.edge === undefined ? null : { borderColor: held.edge }) },
    pressed: { ...paint.pressed, ...(held.litEdge === undefined ? null : { borderColor: held.litEdge }) },
    label: { ...paint.label, color: held.ink },
  };
}
