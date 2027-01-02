import type { TextInk } from './Text.base';
import { POPOVER_DARK_LIFT } from '../../data-display/Popover/Popover.metrics';
import { solidLook } from '../../form/Button/Button.hover';
import { BUTTON_WASH_ALPHA } from '../../form/Button/Button.metrics';
import { WHITE } from '../../../tokens/absolutes';
import { controlPaint, type FillRole } from '../../../tokens/brand-fill';
import { isReadable, mix } from '../../../tokens/color';
import { type ContrastLevel, resolveContrast } from '../../../tokens/contrast.core';
import { inkOn, laidOver, worstRatio } from '../../../tokens/hold-contrast';
import { deepStep, inkFor, type InkLayer, type InkTheme, plainSurfaces, quieter, wordOf } from '../../../tokens/ink-for';
import { inkOver } from '../../../tokens/ink-over';
import { backOnPage, fillAround, isOnOwnFill } from '../../../tokens/page-around';
import { SOFT_SIGNAL_OPACITY } from '../../../tokens/surfaces.core';
import type { ColorValue } from '../../../tokens/vocabulary';
import { onWhiteGround } from '../../../tokens/white-ground';
import { heldOnFill } from '../../../tokens/words-on-fill';

/**
 * THE INK A `Text` DRAWS, for both renderers.
 *
 * Each `ink` names the colour a text starts from and what lies under it. `inkFor`
 * (`tokens/ink-for.ts`) then holds it there at the contrast the theme declares: a
 * colour that already reads is drawn as the theme states it, any other takes the
 * nearest shade that does. No ratio is written here (FUT-8230).
 *
 * `main` is the colour's own ink: a role's `main`, the body ink for `neutral`
 * and the muted ink for `secondary`, held on every plain surface of the theme
 * (the page, the paper, and the raised and sunken ones it states). `light` and
 * `dark` are a role's steps and `deep` its `main` with black mixed in
 * ({@link deepStep}), held on the same surfaces. `onTint` is the same
 * colour drawn on a box tinted with it (`Box`'s `tint`, or a soft ground): it
 * starts from the role's dark step by day and its light step by night; the
 * muted ink moves {@link QUIET_INK_SHARE} of the way to the body ink, alpha
 * included (`mix`, CSS's `color-mix`: MUI's inks are translucent) (FUT-5662,
 * FUT-6981).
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
 * dark where `inverse` would draw it near-white (FUT-7441). `onSolid` is the
 * ink on what `Box`'s `bgStep="solid"` paints: a brand's colour as typed, or a
 * signal's stepped to hold that same ink (FUT-9036). Inside a filled `Box`
 * both are calculated on the fill it really paints, whichever of the two is
 * named. Where `contrastText` does not read there, the other of the product's
 * two inks takes its place. With no filled `Box` around, both are calculated on
 * the page like any other ink.
 *
 * `onPage` is a role's `main` on the plain surfaces, by the name that says so.
 *
 * `onWash` is `onPage` solved on more grounds (FUT-9056): the raised paper a
 * host's own MUI popover may still draw (`background.paper` lifted by {@link POPOVER_DARK_LIFT} of
 * white by night), and the theme's hover and selected washes and a neutral
 * outline button's pressed wash, each flattened over every plain surface and
 * that raised paper. Our popovers draw the plain paper (FUT-7379), where the
 * ink reads higher: a checked chip there sits on rgb(56,56,56) by night, and
 * on rgb(79,79,79) over the raised one.
 *
 * This file imports no MUI and no react-native: each renderer hands it the
 * colours it reads, so the web and native cannot pick different inks.
 */

/** How far the muted ink moves toward the body ink on a tint, 0 to 1. */
export const QUIET_INK_SHARE = 0.3;

/** A palette role's three steps and the ink on its fill, as both renderers' palettes name them. */
export interface InkRole extends FillRole {
  light: string;
  dark: string;
  /** `main` as a word on the page, as the theme calculated it. */
  ink?: string;
}

export interface InkSource {
  mode: 'light' | 'dark';
  text: { primary: string; secondary: string; disabled?: string };
  /** The page's surface, which `inverse` draws in: the colour an ink ground (`bg="inverse"`) is cut out of. */
  paper: string;
  /** The page's ground (`background.default`), which `inverseDefault` draws in. */
  page: string;
  /** The role behind `color`; unused for `neutral` and `secondary`, which are text inks. */
  role?: InkRole;
  /** The translucent washes a row lays under its text (`action.hover`, `action.selected`), which `onWash` holds on. */
  washes?: readonly string[];
  /** The theme the ink is held for: its contrast and the surfaces it states. Left out, the defaults on `page` and `paper`. */
  theme?: InkTheme;
  /** What the text paints under itself (the wash of the `code` variant). */
  under?: string;
  /** Draws the colour quieter, as far as the theme's contrast allows: a `caption` that fades. */
  quiet?: boolean;
}

const themeOf = ({ theme, page, paper }: InkSource): InkTheme => theme ?? { palette: { background: { default: page, paper } } };

/** `surfaces` and the raised paper, bare and under each wash a pressable row lays. */
function washed(source: InkSource, plain: readonly string[]): string[] {
  const raised = source.mode === 'dark' ? laidOver(source.paper, WHITE, POPOVER_DARK_LIFT) : source.paper;
  const surfaces = [...new Set([...plain, raised])];
  const washes = surfaces.flatMap((ground) => [
    ...(source.washes ?? []).map((wash) => inkOn(wash, ground)),
    laidOver(ground, source.text.primary, BUTTON_WASH_ALPHA),
  ]);
  return [...surfaces, ...washes];
}

/** Every ground a pressable row draws: the plain surfaces and the raised paper, bare and under each wash. */
export const washGrounds = (source: InkSource): string[] => washed(source, plainSurfaces(backOnPage(themeOf(source))));

/**
 * An ink named for the page (`onPage`, `onWash`), held on it wherever it stands: a dialog or a menu opened from a filled
 * `Box` reads the same theme as the words straight on the fill, and no shade reads on both. So there the ink goes no
 * further from the typed colour than the page and the paper ask, at the default number, where a step more would only
 * read lower on the fill.
 */
function heldForPage(ink: string, source: InkSource, { onWash, isRole, known, as = 'text' }: { onWash: boolean; isRole: boolean; known?: string; as?: ContrastLevel }): string {
  const theme = themeOf(source);
  const held = inkFor(backOnPage(theme), { ink, known, ofRole: isRole, on: [onWash ? washGrounds(source) : [], source.under ?? []].filter((layer) => layer.length > 0), as, quiet: source.quiet });
  const fill = fillAround(theme);
  if (!fill || !isReadable(ink)) return held;
  const flat: InkTheme = { palette: { background: { default: source.page, paper: source.paper } } };
  const near = isRole ? inkFor(flat, { ink, on: [onWash ? washed(source, [source.page, source.paper]) : []], as }) : ink;
  const faded = source.quiet ? quieter(near) : near;
  const reads = (shade: string): number => worstRatio(shade, fill, Infinity);
  const enough = Math.min(resolveContrast(theme.contrast)[as], reads(faded));
  return [held, near].find((shade) => reads(shade) >= enough) ?? faded;
}

/** `main` held on every ground of {@link washGrounds}, at the theme's number for what it draws: a label's, or an icon's (`nonText`). */
export const holdOnWash = (main: string, source: InkSource, as: ContrastLevel = 'text'): string => heldForPage(main, source, { onWash: true, isRole: true, as });

/** The ink a text starts from, and what lies under it over the plain surfaces. */
interface InkPlan {
  ink: string;
  /** The theme's own answer for `ink` on the page. */
  known?: string;
  /** Whether it is a role's own word ({@link wordOf}). */
  ofRole?: boolean;
  on?: readonly InkLayer[];
}

/**
 * A role's own ink (`contrastText`), or the product's other ink where the role's does not read there: on the fill the `Box`
 * around paints, or, with no fill around, on the page, as any other ink. On a fill no one describes it is not calculated:
 * the ink on the role's `main`, or on its solid fill (`onSolid`).
 */
function onFillPlan(role: InkRole, [color, ink]: readonly [ColorValue, TextInk], source: InkSource): InkPlan {
  const { contrastText } = role;
  const theme = themeOf(source);
  // The brand's own fill never moves, so its ink is the brand's answer; a signal's fill moves under its ink.
  if (isOnOwnFill(theme)) return { ink: ink === 'onSolid' ? controlPaint(theme, color, role, () => solidLook(role), 'text').ink : contrastText };
  const around = fillAround(theme);
  const on = around && [around];
  const reads = (shade: string): boolean => inkFor(theme, { ink: shade, on }) === shade;
  if (reads(contrastText)) return { ink: contrastText, on };
  return { ink: around ? inkOver(around, contrastText) : solidLook(role).ink, on };
}

/** The lightest and the strongest wash a text named `onTint` stands on: a soft ground's, and the strongest `tint` the products give a `Box`. */
const TINT_ALPHAS = [SOFT_SIGNAL_OPACITY, 0.18];

/** The washes of `color` a text named `onTint` stands on, laid over every plain surface. */
const tintUnder = (color: string, source: InkSource): InkLayer =>
  plainSurfaces(themeOf(source)).flatMap((ground) => TINT_ALPHAS.map((share) => laidOver(ground, color, share)));

function rolePlan(role: InkRole, named: readonly [ColorValue, TextInk], source: InkSource): InkPlan {
  const [, ink] = named;
  switch (ink) {
    case 'onFill':
    case 'onSolid':
      return onFillPlan(role, named, source);
    case 'onTint':
      return { ink: source.mode === 'dark' ? role.light : role.dark, on: [tintUnder(role.main, source)] };
    case 'light':
    case 'dark':
      return { ink: role[ink] };
    case 'deep':
      return { ink: deepStep(role.main) };
    default:
      return wordOf(role);
  }
}

/** The body ink, or the muted one. */
function neutralPlan(color: ColorValue, ink: TextInk, source: InkSource): InkPlan {
  const { text } = source;
  const typed = color === 'secondary' ? text.secondary : text.primary;
  // `onPage` and `onWash` are named for a paper opened from the fill, which reads the same theme.
  const own = ink === 'onPage' || ink === 'onWash' ? typed : heldOnFill(themeOf(source), typed);
  if (ink !== 'onTint') return { ink: own };
  // The muted ink moves toward the body ink on a tint; the body ink moves nowhere.
  return { ink: color === 'secondary' ? mix(own, text.primary, QUIET_INK_SHARE) : own, on: [tintUnder(text.primary, source)] };
}

function planOf(color: ColorValue, ink: TextInk, source: InkSource): InkPlan {
  const { role } = source;
  // On an ink ground every colour reads as the surface it is cut from.
  if (ink === 'inverse') return { ink: source.paper, on: [source.text.primary] };
  if (ink === 'inverseDefault') return { ink: source.page, on: [source.text.primary] };
  if (color !== 'neutral' && color !== 'secondary' && role !== undefined) return rolePlan(role, [color, ink], source);
  return neutralPlan(color, ink, source);
}

/** A word on a fixed white: in the role's colour, or its deep step; in the page's black with no role. Undefined for any other ink. */
function whiteInk(ink: TextInk, { mode, theme, role }: InkSource): string | undefined {
  const white = { ...theme?.palette, mode };
  if (ink === 'onWhite') return onWhiteGround(white, role?.main);
  return ink === 'deepOnWhite' ? onWhiteGround(white, role && deepStep(role.main)) : undefined;
}

/** The inks no contrast rule moves: a role's `darkAsTyped` and `onFillAsTyped`, the two on white, and the words of a control that is off (`disabled`). Undefined for any other. */
function asTyped(color: ColorValue, ink: TextInk, source: InkSource): string | undefined {
  if (ink === 'disabled') return source.text.disabled;
  const role = color === 'neutral' || color === 'secondary' ? undefined : source.role;
  const white = whiteInk(ink, { ...source, role });
  if (white !== undefined) return white;
  if (ink === 'darkAsTyped') return role?.dark;
  return ink === 'onFillAsTyped' ? role?.contrastText : undefined;
}

/** The ink for `color` at the step `ink` names, held at the theme's contrast, but for the ones drawn {@link asTyped}. */
export function inkOf(color: ColorValue, ink: TextInk, source: InkSource): string {
  const typed = asTyped(color, ink, source);
  if (typed !== undefined) return typed;
  const { ink: start, known, ofRole, on = [] } = planOf(color, ink, source);
  if (ink === 'onPage' || ink === 'onWash') return heldForPage(start, source, { onWash: ink === 'onWash', isRole: start === source.role?.main, known });
  return inkFor(themeOf(source), { ink: start, known, ofRole, on: source.under === undefined ? on : [...on, source.under], quiet: source.quiet });
}
