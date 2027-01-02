import type { BoxBaseProps, BoxBorderColor, BoxBorderStep, BoxTint } from './Box.base';
import { isBrand } from '../../../tokens/brand-fill';
import { tintOf as typedMain } from '../../../tokens/declared-role';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { flatTint } from '../../../tokens/flat-tint';
import { glassOf, paneOf } from '../../../tokens/glass';
import { absoluteOver, paintedOver } from '../../../tokens/hold-contrast';
import { deepStep, type InkTheme, plainSurfaces } from '../../../tokens/ink-for';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { backOnPage, fillAround, handedDown, handedTheme, isAsTyped, onWash, unwashed } from '../../../tokens/page-around';
import { maybeOver } from '../../../tokens/role-paint';
import { solidLook } from '../../form/Button/Button.hover';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import { onWhiteGround } from '../../../tokens/white-ground';
import { markHere, numberOn, statedMark } from '../../../tokens/words-on-fill';

/**
 * EVERY COLOUR A BOX DRAWS, resolved once for both renderers: `box-layout.ts`
 * calls these for the web's `sx` and native's `style`, so the two draw the
 * same string. Each colour is read from the theme of the current scheme; the
 * one fixed value is `white`, from the tokens.
 */

/** The background slot each surface paints; the web Box paints `raised`/`sunken` from the host's surfaces instead. */
const SURFACE_SLOT = { default: 'default', paper: 'paper', raised: 'paper', sunken: 'default' } as const;

/** The palette role behind each soft ground. */
const SOFT_ROLE = { 'soft-success': 'success', 'soft-warning': 'warning', 'soft-danger': 'danger', 'soft-info': 'info' } as const;

type PaperGround = keyof typeof SURFACE_SLOT | keyof typeof SOFT_ROLE;

const isSoft = (bg: PaperGround): bg is keyof typeof SOFT_ROLE => bg in SOFT_ROLE;
const isPaperGround = (bg: string): bg is PaperGround => bg in SURFACE_SLOT || bg in SOFT_ROLE;

/** A surface, or `softSignal`'s default: the web Box paints the host's `uiSoftSignal` over it when one is stated. */
const paperGround = (theme: UiTheme, bg: PaperGround): string =>
  isSoft(bg) ? flatTint(theme.palette.background.paper, theme.palette[SOFT_ROLE[bg]].main) : theme.palette.background[SURFACE_SLOT[bg]];

/** How much of the body ink `inverse-opaque` mixes into the paper. */
const INVERSE_OPAQUE_STRENGTH = 0.9;

/** `always-light` is `white` by its role, for a screen that may not name a colour. */
const isWhite = (bg: string): bg is 'white' | 'always-light' => bg === 'white' || bg === 'always-light';

const typedThemes = new WeakMap<object, Map<string | undefined, object>>();

/**
 * `theme` for what stands on a Box that is no page (`bg="inverse"`, a role's fill, a `white` tile by night): an ink
 * moved to read on the page can move the wrong way there, so all of them are handed down as the theme typed them.
 * It states no ground to calculate on, for a paper inside that is drawn by anything but a Box (a Card, a menu, a
 * host's own dialog) reads the same theme, and an ink moved for the band would be lost on it.
 * `painted` is what the Box paints, step and all, and lets through what lies around where it is see-through: a word that
 * asks for the ink on a fill is calculated on it. It starts from the theme the Box RECEIVES, so what a host changed on a
 * theme of its own in between (a `contrast`) goes on inside.
 */
export const wordsAsTyped = <T extends InkTheme>(theme: T, painted?: string): T => {
  const perFill = typedThemes.get(theme) ?? new Map<string | undefined, object>();
  const known = perFill.get(painted) as T | undefined;
  if (known) return known;
  const page = backOnPage(theme);
  const around = fillAround(theme) ?? plainSurfaces(page);
  const fill = painted === undefined ? undefined : [...new Set(paintedOver([painted], around))];
  const typed = handedTheme({ ...page, palette: handedDown({ ...page.palette }, page.palette), pageTheme: page, paintedOn: { grounds: [], typedOn: [], fill, as: painted === undefined ? undefined : numberOn(page.palette, painted) } });
  typedThemes.set(theme, perFill.set(painted, typed));
  return typed;
};

/** Grounds that let what lies around show through: the theme's washes, as a `tint` is one of any colour. */
const WASHES: readonly string[] = ['selected', 'hover', 'divider'];

/**
 * Whether an opaque `bg` is no page: the body ink (dark by day, light by night), a role's fill, and the white of a
 * QR code's tile by night. The surfaces and the soft grounds are the page's own paper.
 */
const leavesThePage = (bg: string, { palette }: InkTheme): boolean =>
  !isPaperGround(bg) && (!isWhite(bg) || absoluteOver([palette.background.paper], ABSOLUTE_INK) === ABSOLUTE_INK.white);

/** Whether the Box is drawn see-through as a whole, its words with it. */
const isFaded = ({ grayscale, inert, opacity = 1 }: Pick<BoxBaseProps, 'grayscale' | 'inert' | 'opacity'>): boolean => grayscale === 'faded' || Boolean(inert) || opacity < 1;

/** `theme` under a wash drawn as `painted`: part of the fill around, or laid on the page. */
const washedTheme = <T extends InkTheme>(theme: T, painted?: string): T => {
  if (fillAround(theme)) return wordsAsTyped(theme, painted);
  return painted === undefined ? theme : onWash(theme, painted);
};

/**
 * The theme a Box's content reads: on a ground that is no page its words keep the inks the theme typed
 * ({@link wordsAsTyped}), and a Box that paints the page's paper inside it is back on the page. A wash is the page's
 * where it lies on the page (only a control's label is calculated on it: `onWash`), and part of the fill where one lies
 * around. `painted` is the colour the Box draws under them.
 */
export function contentTheme<T extends InkTheme>(theme: T, { bg, tint, ...look }: Pick<BoxBaseProps, 'bg' | 'tint' | 'grayscale' | 'inert' | 'opacity'>, painted?: string): T {
  if (tint !== undefined || (bg !== undefined && WASHES.includes(bg))) return washedTheme(theme, painted);
  if (bg === undefined || bg === 'transparent') return theme;
  // A fill drawn faded lets through what no one describes: its words keep the ink typed for it.
  if (leavesThePage(bg, theme)) return wordsAsTyped(theme, isFaded(look) ? undefined : painted);
  return isAsTyped(theme) ? backOnPage(theme) : unwashed(theme);
}

/** What `bgStep="solid"` paints: a brand's colour as typed, a signal's moved until its ink reads. `Text`'s `ink="onSolid"` is calculated on it. */
export const solidFill = ({ palette }: UiTheme, bg: keyof typeof palette & ColorValue): string => (isBrand(bg) ? typedMain(palette[bg]) : solidLook(palette[bg]).ground);

/** A palette slot as a fill, at the step `bgStep` names. */
function roleFill(theme: UiTheme, bg: keyof UiTheme['palette'] & ColorValue, step: BoxBaseProps['bgStep']): string {
  if (step === 'solid') return solidFill(theme, bg);
  return step === 'deep' ? deepStep(theme.palette[bg].main) : theme.palette[bg].main;
}

const isOwnGround = (bg: string): bg is 'selected' | 'hover' | 'divider' => bg === 'selected' || bg === 'hover' || bg === 'divider';

export function background(theme: UiTheme, bg: NonNullable<BoxBaseProps['bg']>, step: BoxBaseProps['bgStep'] = 'main'): string {
  if (bg === 'transparent') return 'transparent';
  // White by day and by night, from the tokens: the tile behind a QR code, which a scanner reads dark on light.
  if (isWhite(bg)) return ABSOLUTE_INK.white;
  // The body ink as a solid ground: dark by day, light by night (`Text`'s `ink="inverse"` reads on it).
  if (bg === 'inverse') return theme.palette.text.primary;
  // The same ink flattened onto the paper, so nothing shows through a floating layer.
  if (bg === 'inverse-opaque') return flatTint(theme.palette.background.paper, theme.palette.text.primary, INVERSE_OPAQUE_STRENGTH);
  // The theme's own action grounds, not a tint that approximates them.
  // Or the colour it draws its lines in, as a ground: what a gap shows of it reads as a line.
  if (isOwnGround(bg)) return bg === 'divider' ? theme.palette.divider : theme.palette.action[bg];
  return isPaperGround(bg) ? paperGround(theme, bg) : roleFill(theme, bg, step);
}

/** What a Box paints inside its border, where the border is read beside it too: a wash, or the page's own paper. A role's fill is its own edge. */
export function groundInside(theme: UiTheme, { bg, bgStep, tint }: Pick<BoxBaseProps, 'bg' | 'bgStep' | 'tint'>): string | undefined {
  if (tint !== undefined) return tintOf(theme, tint);
  return bg === undefined || bg === 'transparent' || (!WASHES.includes(bg) && leavesThePage(bg, theme)) ? undefined : background(theme, bg, bgStep);
}

/** The theme inks a tint or a border may name: the body ink, the secondary one and (a border only) the disabled one. */
const TEXT_INK = { text: 'primary', 'text-secondary': 'secondary', 'text-disabled': 'disabled' } as const;

const isTextInk = (color: string): color is keyof typeof TEXT_INK => color in TEXT_INK;

/** The wash's colour at its alpha: `alpha` from the tokens, the same string on both renderers. */
export function tintOf(theme: UiTheme, tint: BoxTint): string {
  return glassOf(paneOf(isTextInk(tint.color) ? theme.palette.text[TEXT_INK[tint.color]] : theme.palette[tint.color].main, tint.alpha));
}

type Fill = Pick<BoxBaseProps, 'bg' | 'bgStep' | 'tint' | 'ground'>;

/** What a Box fills itself with: its `tint`, else its `bg`. */
const fillOf = (theme: UiTheme, { bg, bgStep, tint }: Fill): string | undefined => {
  if (tint !== undefined) return tintOf(theme, tint);
  return bg === undefined ? undefined : background(theme, bg, bgStep);
};

/** That fill as it shows: flattened on the `ground` under it, where there is one. */
export function paintedOn(theme: UiTheme, props: Fill): string | undefined {
  const fill = fillOf(theme, props);
  return fill === undefined || props.ground === undefined ? fill : paintedOver([fill], [background(theme, props.ground)])[0];
}

/** The two of them as they are, for the web: the fill laid over the ground. Undefined where the Box has not both. */
export function layersOf(theme: UiTheme, props: Fill): { ground: string; fill: string } | undefined {
  const fill = fillOf(theme, props);
  return fill === undefined || props.ground === undefined ? undefined : { fill, ground: background(theme, props.ground) };
}

/** An edge at the alpha asked for it: drawn faint on purpose, it is as the caller asked, and so is the disabled ink. Undefined for an edge that is calculated. */
const asAsked = (color: BoxBorderColor, typed: string, { step, alpha: borderAlpha }: LineLook): string | undefined => {
  if (borderAlpha !== undefined && Number.isFinite(borderAlpha)) return glassOf(paneOf(typed, borderAlpha));
  return color === 'text-disabled' || isOnWhite(step) ? typed : undefined;
};

/** The colours of a line that tell no state: the divider, a field's edge, none. */
type PlainLine = 'divider' | 'on-sunken' | 'field' | 'transparent';

const isPlainLine = (color: BoxBorderColor): color is PlainLine =>
  color === 'divider' || color === 'on-sunken' || color === 'field' || color === 'transparent';

function plainLine({ palette }: UiTheme, color: PlainLine): string {
  if (color === 'transparent') return 'transparent';
  return color === 'field' ? resolveFieldEdge(palette.divider, palette.background.paper) : palette.divider;
}

/** How a line is asked for: its step, its own `alpha`, what the Box paints `inside` it, and the theme that carries what is painted `around`. */
interface LineLook {
  step?: BoxBorderStep;
  alpha?: number;
  inside?: string;
  around?: InkTheme;
}

/** Either of a line's steps on a fixed white, where the colour is drawn as it is typed for that ground. */
const isOnWhite = (step?: BoxBorderStep): step is 'onWhite' | 'deepOnWhite' => step === 'onWhite' || step === 'deepOnWhite';

/** The colour a line starts from: a theme ink, or a palette slot's step, each as it is drawn on a fixed white where the step says so. */
function typedLine({ palette, hostBlack }: UiTheme, color: Exclude<BoxBorderColor, PlainLine>, step: BoxBorderStep): string {
  const white = { hostBlack, ...palette };
  if (isTextInk(color)) return isOnWhite(step) ? onWhiteGround(white) : palette.text[TEXT_INK[color]];
  if (!isOnWhite(step)) return palette[color][step];
  return onWhiteGround(white, step === 'onWhite' ? palette[color].main : deepStep(palette[color].main));
}

/**
 * A border or ring colour: the divider, a theme ink, none (`transparent`), or
 * a palette slot's step (`main` unless named). `borderAlpha` sets the alpha of
 * an ink or a palette step, and of nothing else. `on-sunken` is the divider
 * here: the web Box draws the host's `borderOnSunken` over it on a border.
 * A line in a colour tells a state (picked, focused), so it is held at the theme's `nonText` on what lies around the Box,
 * and on the wash or the paper the Box paints `inside` its border.
 */
export function borderColorOf(theme: UiTheme, color: BoxBorderColor, { step = 'main', alpha: borderAlpha, inside, around = theme }: LineLook = {}): string {
  if (isPlainLine(color)) return plainLine(theme, color);
  const typed = typedLine(theme, color, step);
  const asked = asAsked(color, typed, { step, alpha: borderAlpha });
  if (asked !== undefined) return asked;
  const over = inside === undefined ? [] : [maybeOver(inside)];
  return !isTextInk(color) && step === 'main' ? markHere(around, theme.palette[color], over) : statedMark(around, typed, over);
}
