import type { TextInk } from './Text.base';
import { mix } from '../../../tokens/color';
import { declaredPair } from '../../../tokens/declared-role';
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
 * `inverse` is the page's surface colour (`background.paper`) whatever the
 * colour: text on an ink ground, a `Box` with `bg="inverse"` or a `text` tint
 * at full strength, which `onTint` would draw dark on dark. It is a step of
 * its own rather than `onTint` made aware of the ground: a `Text` cannot see
 * the box it sits in (no context carries a tint on either renderer), so an
 * `onTint` that guessed would change every tinted text the hosts already draw.
 *
 * `onFill` is the role's `contrastText`: text on a `Box` filled with the
 * role (`bg="primary"`), which a light brand colour (a yellow, a gold) needs
 * dark where `inverse` would draw it near-white (FUT-7441). The theme solves
 * `contrastText` against the role's `main`, which is what `bg` fills with.
 *
 * This file imports no MUI and no react-native: each renderer hands it the
 * three colours it reads, so the web and native cannot pick different inks.
 */

/** How far the muted ink moves toward the body ink on a tint, 0 to 1. */
export const QUIET_INK_SHARE = 0.3;

/** A palette role's three steps and the ink on its fill, as both renderers' palettes name them. */
export interface InkRole {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
}

export interface InkSource {
  mode: 'light' | 'dark';
  text: { primary: string; secondary: string };
  /** The page's surface, which `inverse` draws in: the colour an ink ground (`bg="inverse"`) is cut out of. */
  paper: string;
  /** The page's ground (`background.default`), which `inverseDefault` draws in. */
  page: string;
  /** The role behind `color`; unused for `neutral` and `secondary`, which are text inks. */
  role?: InkRole;
}

export function inkOf(color: ColorValue, ink: TextInk, source: InkSource): string {
  // On an ink ground every colour reads as the surface it is cut from.
  if (ink === 'inverse') return source.paper;
  if (ink === 'inverseDefault') return source.page;
  if (color === 'neutral') return source.text.primary;
  if (color === 'secondary') {
    return ink === 'onTint' ? mix(source.text.secondary, source.text.primary, QUIET_INK_SHARE) : source.text.secondary;
  }
  return source.role === undefined ? source.text.primary : roleInk(source.role, ink, source.mode);
}

/** A fixed step of a role, the same in both modes. */
export const isStep = (ink: TextInk): ink is 'light' | 'dark' => ink === 'light' || ink === 'dark';

/** A role's step: `main`, a fixed `light`/`dark` in both modes, the ink on its fill, or `onTint`'s dark by day and light by night. */
function roleInk(role: InkRole, ink: TextInk, mode: InkSource['mode']): string {
  if (ink === 'main') return role.main;
  if (ink === 'onFill') return role.contrastText;
  if (isStep(ink)) return role[ink];
  return mode === 'dark' ? role.light : role.dark;
}

/** Whether the text answers to the role its Box is filled with; the page's surface is an ink of its own. */
export const heldOnFill = (ink: TextInk): boolean => ink !== 'inverse' && ink !== 'inverseDefault';

/** The colour as the theme was given it, on `page`: what a role's fill as typed was drawn under. */
export const typedInk = (color: ColorValue, ink: TextInk, page: Pick<InkSource, 'text' | 'mode'>, role: InkRole | undefined): string =>
  inkOf(color, ink, { mode: page.mode, text: page.text, paper: '', page: '', role: role && { ...role, ...declaredPair(role) } });
