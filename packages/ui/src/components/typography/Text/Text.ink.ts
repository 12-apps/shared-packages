import type { TextInk } from './Text.base';
import { holdContrast, INK_ENDS, LABEL_MIN_CONTRAST, solidLook } from '../../form/Button/Button.hover';
import { POPOVER_DARK_LIFT } from '../../data-display/Popover/Popover.metrics';
import { BUTTON_WASH_ALPHA } from '../../form/Button/Button.metrics';
import { alpha, blend, decomposeColor, mix } from '../../../tokens/color';
import { WHITE } from '../../../tokens/shadow';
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
 * `onPage` and `onSolid` are the two that HOLD 4.5:1 (FUT-9036): MUI's
 * `contrastText` takes white wherever white clears 3:1, and a brand `main` is
 * not solved against the page at all. `onPage` steps the role's `main` with
 * `holdContrast` until it reads on both page grounds; `onSolid` is the ink of
 * `solidLook`, the pair `Box`'s `bgStep="solid"` fills under it. Both are the
 * shared AA helpers native `Button` and `Tabs` already draw with.
 *
 * `onWash` is `onPage` solved on more grounds (FUT-9056): the raised paper a
 * host's own MUI popover may still draw (`background.paper` lifted by {@link POPOVER_DARK_LIFT} of
 * white by night), and the theme's hover and selected washes and a neutral
 * outline button's pressed wash, each flattened over the page, the paper and
 * that raised paper. Our popovers draw the plain paper (FUT-7379), where the ink
 * reads higher: a checked chip there sits on rgb(56,56,56) by night, and on
 * rgb(79,79,79) over the raised one.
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
  /** The translucent washes a row lays under its text (`action.hover`, `action.selected`), which `onWash` holds on. */
  washes?: readonly string[];
}

/** A translucent `wash` as the eye sees it over the opaque `ground`. */
const washOver = (ground: string, wash: string): string => blend(ground, wash, decomposeColor(wash).values[3] ?? 1);

/**
 * Every ground `onWash` holds on: page, paper and raised paper, bare and under
 * each wash: the source's row washes and the body-ink wash a neutral outline
 * `Button` paints while pressed.
 */
export function washGrounds(source: InkSource): string[] {
  const raised = source.mode === 'dark' ? blend(source.paper, WHITE, POPOVER_DARK_LIFT) : source.paper;
  const surfaces = [source.page, source.paper, raised];
  const washes = [...(source.washes ?? []), alpha(source.text.primary, BUTTON_WASH_ALPHA)];
  return [...surfaces, ...surfaces.flatMap((ground) => washes.map((wash) => washOver(ground, wash)))];
}

/**
 * The wash ink: `main` held at `min` on every one of {@link washGrounds}.
 * Text holds a label at {@link LABEL_MIN_CONTRAST}; `Icon ink="onWash"` holds
 * a glyph at the 3:1 non-text floor (WCAG 1.4.11) through this same solver.
 */
export const holdOnWash = (main: string, source: InkSource, min: number = LABEL_MIN_CONTRAST): string =>
  holdContrast(main, washGrounds(source), min, INK_ENDS);

export function inkOf(color: ColorValue, ink: TextInk, source: InkSource): string {
  // On an ink ground every colour reads as the surface it is cut from.
  if (ink === 'inverse') return source.paper;
  if (ink === 'inverseDefault') return source.page;
  if (color === 'neutral') return source.text.primary;
  if (color === 'secondary') {
    return ink === 'onTint' ? mix(source.text.secondary, source.text.primary, QUIET_INK_SHARE) : source.text.secondary;
  }
  if (source.role === undefined) return source.text.primary;
  if (ink === 'onPage') return holdContrast(source.role.main, [source.page, source.paper], LABEL_MIN_CONTRAST, INK_ENDS);
  if (ink === 'onWash') return holdOnWash(source.role.main, source);
  return roleInk(source.role, ink, source.mode);
}

/** A role's step: `main`, a fixed `light`/`dark` in both modes, the ink on its fill, or `onTint`'s dark by day and light by night. */
function roleInk(role: InkRole, ink: TextInk, mode: InkSource['mode']): string {
  if (ink === 'main') return role.main;
  if (ink === 'onSolid') return solidLook(role).ink;
  if (ink === 'onFill') return role.contrastText;
  if (ink === 'light' || ink === 'dark') return role[ink];
  return mode === 'dark' ? role.light : role.dark;
}
