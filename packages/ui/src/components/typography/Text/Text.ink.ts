import type { TextInk } from './Text.base';
import { mix } from '../../../tokens/color';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * THE INK A `Text` DRAWS, for both renderers.
 *
 * `main` is the colour's own ink: a role's `main`, the body ink for `neutral`
 * and the muted ink for `secondary`. `onTint` is the same colour drawn on a
 * box tinted with it (`Box`'s `tint`): a role's `main` on its own wash falls
 * under 4.5:1, so it takes the role's dark step by day and its light step by
 * night; the muted ink moves {@link QUIET_INK_SHARE} of the way to the body
 * ink, alpha included (`mix`, CSS's `color-mix`: MUI's inks are translucent),
 * which holds 4.5:1 on a washed card in both modes (FUT-5662, FUT-6981).
 *
 * This file imports no MUI and no react-native: each renderer hands it the
 * three colours it reads, so the web and native cannot pick different inks.
 */

/** How far the muted ink moves toward the body ink on a tint, 0 to 1. */
export const QUIET_INK_SHARE = 0.3;

/** A palette role's three steps, as both renderers' palettes name them. */
export interface InkRole {
  main: string;
  light: string;
  dark: string;
}

export interface InkSource {
  mode: 'light' | 'dark';
  text: { primary: string; secondary: string };
  /** The role behind `color`; unused for `neutral` and `secondary`, which are text inks. */
  role?: InkRole;
}

export function inkOf(color: ColorValue, ink: TextInk, source: InkSource): string {
  if (color === 'neutral') return source.text.primary;
  if (color === 'secondary') {
    return ink === 'onTint' ? mix(source.text.secondary, source.text.primary, QUIET_INK_SHARE) : source.text.secondary;
  }
  const role = source.role;
  if (role === undefined) return source.text.primary;
  if (ink === 'main') return role.main;
  return source.mode === 'dark' ? role.light : role.dark;
}
