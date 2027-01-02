import { BLACK } from './absolutes';
import { alpha, isReadable, mix } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import type { DeclaredRole } from './declared-role';
import { absoluteOver, paintedOver, rgbaValues, stepUntilHeld, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './absolute-ink.core';
import { type Surfaced, type SurfaceKeys, wordGrounds } from './page-around';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';
import { raisedEdgeColor } from './raised-paper.core';
import { remember } from './remember';

/**
 * THE INK OF A WORD OR AN ICON, CALCULATED FROM THE THEME (FUT-8225, FUT-8230).
 *
 * A component says which ink it wants and what it paints under it. The ratio is never the
 * component's to say: it is the one the theme declares (`theme.contrast`), or the defaults of
 * `./contrast.core`. No renderer behind it: MUI's theme on the web and `UiTheme` on native both fit.
 */

/** What {@link inkFor} reads of a theme, on either renderer. */
export interface InkTheme extends GroundedTheme, SurfaceKeys {
  uiSurfaces?: { raised?: string; sunken?: string };
  pageTheme?: Surfaced;
}

/** One layer painted under the ink: a colour, or every colour it may have (at rest and hovered, the stops of a gradient). */
export type InkLayer = string | readonly string[];

export interface InkRequest {
  /** The ink wanted, as the theme gives it: `theme.palette.text.secondary`, a role's `main`. */
  ink: string;
  /**
   * What the component paints under the ink, the lowest layer first, over the theme's plain
   * surfaces. Left out, the ink stands straight on them: the page, the paper, and the raised and
   * sunken surfaces the theme states.
   */
  on?: readonly InkLayer[];
  /** What the ink draws, which says the theme's number it is held at: `text` unless named. */
  as?: ContrastLevel;
  /** The answer the theme carries for `ink` on its plain surfaces ({@link wordOf}): read, and not calculated again. */
  known?: string;
  /** Whether the ink is a role's own word, which a raised Card holds by night too: see {@link raisedByNight}. */
  ofRole?: boolean;
  /** A quieter ink than the one asked for (a caption, an author), as far as the theme's number allows. */
  quiet?: boolean;
}

/**
 * A role as a word or an icon: its `main`, and the `ink` the theme carries for it. A host that writes another `main`
 * over a theme already made leaves the old `ink` beside it, and only a brand says which `main` its own is for.
 */
export const wordOf = ({ main, ink, declared }: { main: string; ink?: string; declared?: DeclaredRole }): Pick<InkRequest, 'ink' | 'known' | 'ofRole'> => ({
  ink: main,
  ofRole: true,
  known: declared?.to?.main === main ? ink : undefined,
});

/** How much of its ink a quiet word keeps, before the theme's number is asked. */
const QUIET_SHARE = 0.8;

/** Rounded UP to a hundredth, the finest alpha a renderer keeps: cut down to one, the word would read lower than asked. */
const quietShare = (share: number): number => Math.ceil(Number((share * QUIET_SHARE * 100).toFixed(4))) / 100;

/** `ink` at the share a quiet word keeps. */
export const quieter = (ink: string): string => alpha(ink, quietShare(rgbaValues(ink)[3] ?? 1));

/** How much black {@link deepStep} mixes in, 0 to 1. */
const DEEP_SHARE = 0.22;

/** A role's `main` with a little black in it: a word deeper than `main` and livelier than `dark`. */
export const deepStep = (main: string): string => mix(main, BLACK, DEEP_SHARE);

const reported = new Set<string>();

/** Says once, in development, that no ratio can be read from `color`. */
function report(color: string): void {
  if (reported.has(color)) return;
  reported.add(color);
  // eslint-disable-next-line no-console -- a dev warning about the colour given has no other channel.
  console.warn(`@12-apps/ui: no contrast can be read from the colour "${color}", so it is drawn as given. Use #nnn, #nnnnnn, rgb(), rgba(), hsl() or hsla().`);
}

/**
 * The surfaces a word may stand on with nothing painted under it: the grounds the theme or the
 * surface around it states, else every plain surface, the page, the paper, the raised and the
 * sunken one. A stated surface that reads the other absolute than the page is left out: a dark
 * scope that spreads its light host's theme still carries the host's surfaces, and no ink reads on both.
 */
export const plainSurfaces = (theme: InkTheme): readonly string[] => {
  const own = wordGrounds(theme) ?? theme.heldOn ?? (theme.pageTheme ? undefined : theme.grounds);
  if (own) return own.filter(isReadable);
  const flat = flatGrounds(theme).filter(isReadable);
  const side = absoluteOver(flat, ABSOLUTE_INK);
  const { raised = '', sunken = '' } = theme.uiSurfaces ?? {};
  return [...flat, ...paintedOver([raised, sunken].filter(isReadable), flat).filter((surface) => absoluteOver([surface], ABSOLUTE_INK) === side)];
};

/** Every colour that may lie right under the ink. A layer no ratio can be read from is left out. */
export const groundsUnder = (theme: InkTheme, on: readonly InkLayer[]): string[] => [
  ...new Set(on.reduce<readonly string[]>((grounds, layer) => {
    const colours = [layer].flat().filter(isReadable);
    return colours.length > 0 ? paintedOver(colours, grounds) : grounds;
  }, plainSurfaces(theme))),
];

/** `color` at more and more of its own opacity, up to all of it; nothing for an opaque one. */
const thicker = (color: string): string[] => {
  const share = rgbaValues(color)[3] ?? 1;
  const from = Math.floor(share * 100);
  return Array.from({ length: 100 - from }, (_, index) => alpha(color, (from + index + 1) / 100));
};

const held = remember<string>(2000);

/**
 * `ink`, or the nearest shade of it that makes `min` on every one of `grounds`. A see-through ink
 * is laid thicker first, which keeps its colour. Then it walks to white or black,
 * whichever reads better there, by the 4% steps of `lighten` and `darken` that this package's
 * labels have always moved by: a finer walk stops nearer the number and reads lower than they did.
 * Where no shade makes it (a mid-tone fill, a very high number) the one that reads best is returned.
 */
export const nearestHeld = (ink: string, grounds: readonly string[], min: number): string => {
  const reads = (shade: string): number => worstRatio(shade, grounds, min);
  if (reads(ink) >= min) return ink;
  return held([ink, min, ...grounds].join('|'), () => {
    const solid = thicker(ink);
    return solid.find((shade) => reads(shade) >= min) ?? stepUntilHeld(solid[solid.length - 1] ?? ink, reads, min, ABSOLUTE_INK);
  });
};

const answers = remember<string>(500);

/** Whether the words of `theme` stand on its own page: a surface around them, or a palette held on other grounds, has its own answers. */
const onOwnPage = (theme: InkTheme): boolean => !(theme.heldOn ?? theme.grounds ?? wordGrounds(theme));

/** By night, the paper as MUI lightens it at elevation 1 (a Card): `checkThemeDefinition` reads a role's word on it too. */
const raisedByNight = (theme: InkTheme): string[] => {
  const { paper } = theme.palette.background;
  return isReadable(paper) && absoluteOver(flatGrounds(theme).filter(isReadable), ABSOLUTE_INK) === ABSOLUTE_INK.white ? [raisedEdgeColor(paper, 1)] : [];
};

/** {@link plainSurfaces}, and on the page by night a Card's lifted paper: what an ink that is not calculated again on a Card has to read on. */
export const cardSurfaces = (theme: InkTheme): string[] => [...plainSurfaces(theme), ...(onOwnPage(theme) ? raisedByNight(theme) : [])];

const calculated = (theme: InkTheme, { ink, on = [], as = 'text', quiet, known, ofRole }: InkRequest, plain: boolean): string => {
  const start = quiet ? quieter(ink) : ink;
  const onPage = onOwnPage(theme);
  const grounds = [...groundsUnder(theme, on), ...(ofRole && onPage && on.length === 0 ? raisedByNight(theme) : [])];
  const min = resolveContrast(theme.contrast)[as];
  const reads = (shade?: string): boolean => shade !== undefined && worstRatio(shade, grounds, min) >= min;
  const carried = plain && onPage ? known : undefined;
  return [start, carried].find(reads) ?? nearestHeld(start, grounds, min);
};

/**
 * The ink to draw. One that already makes the theme's number is returned byte for byte. One no
 * ratio can be read from (`var(--brand)`, `currentColor`) is returned as given, and reported in development.
 * An answer is calculated once per theme object, however many components ask for it.
 */
export function inkFor(theme: InkTheme, request: InkRequest): string {
  const { ink } = request;
  if (!isReadable(ink)) {
    // `process.env.NODE_ENV` written out, which a bundler replaces and then drops the warning whole; a browser has no `process` to ask.
    if (typeof process !== 'undefined' && process.env.NODE_ENV !== 'production') report(ink);
    return ink;
  }
  // A word on the plain surfaces is most of what is asked: its ink alone is the key, and none is built.
  const plain = !request.on?.length && !request.quiet && (request.as ?? 'text') === 'text';
  return answers(plain ? `${ink}${request.ofRole ? ' of a role' : ''}` : JSON.stringify(request), () => calculated(theme, request, plain), theme);
}
