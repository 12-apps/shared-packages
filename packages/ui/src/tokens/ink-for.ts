import { alpha, darken, isReadable, lighten } from './color';
import { resolveContrast, type UiContrast } from './contrast.core';
import { absoluteOver, isTranslucent, paintedOver, rgbaValues, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { type Surfaced, type SurfaceKeys, wordGrounds } from './page-around';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';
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
  as?: keyof UiContrast;
  /** A quieter ink than the one asked for (a caption, an author), as far as the theme's number allows. */
  quiet?: boolean;
}

/** How much of its ink a quiet word keeps, before the theme's number is asked. */
const QUIET_SHARE = 0.8;

/** Rounded UP to a hundredth, the finest alpha a renderer keeps: cut down to one, the word would read lower than asked. */
const quietShare = (share: number): number => Math.ceil(Number((share * QUIET_SHARE * 100).toFixed(4))) / 100;

/** One step of lightness, and the steps from a colour to white or black. */
const STEP = 0.04;
const STEPS = Array.from({ length: 1 / STEP }, (_, index) => (index + 1) * STEP);

const reported = new Set<string>();

/** Written out as `process.env.NODE_ENV`, which a bundler replaces: a browser has no `process` to ask. */
const isDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
};

/** Says once, in development, that no ratio can be read from `color`. */
function report(color: string): void {
  if (reported.has(color) || !isDevelopment()) return;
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
  const stated = [theme.uiSurfaces?.raised, theme.uiSurfaces?.sunken].filter((surface) => surface !== undefined).filter(isReadable);
  return [...flat, ...paintedOver(stated, flat).filter((surface) => absoluteOver([surface], ABSOLUTE_INK) === side)];
};

/** Every colour that may lie right under the ink. A layer no ratio can be read from is left out. */
const groundsUnder = (theme: InkTheme, on: readonly InkLayer[]): string[] => [
  ...new Set(on.reduce<readonly string[]>((grounds, layer) => {
    const colours = [layer].flat().filter(isReadable);
    return colours.length > 0 ? paintedOver(colours, grounds) : grounds;
  }, plainSurfaces(theme))),
];

/** `color` at more and more of its own opacity, up to all of it. */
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
const nearestHeld = (ink: string, grounds: readonly string[], min: number): string => {
  const reads = (shade: string): number => worstRatio(shade, grounds, min);
  if (reads(ink) >= min) return ink;
  return held([ink, min, ...grounds].join('|'), () => {
    const shift = absoluteOver(grounds, ABSOLUTE_INK) === ABSOLUTE_INK.white ? lighten : darken;
    const solid = isTranslucent(ink) ? thicker(ink) : [];
    const opaque = solid[solid.length - 1] ?? ink;
    const shades = [ink, ...solid, ...STEPS.map((step) => shift(opaque, step))];
    return shades.find((shade) => reads(shade) >= min) ?? shades.reduce((best, shade) => (reads(shade) > reads(best) ? shade : best));
  });
};

/**
 * The ink to draw. One that already makes the theme's number is returned byte for byte. One no
 * ratio can be read from (`var(--brand)`, `currentColor`) is returned as given, and reported in development.
 */
export function inkFor(theme: InkTheme, { ink, on = [], as = 'text', quiet = false }: InkRequest): string {
  if (!isReadable(ink)) {
    report(ink);
    return ink;
  }
  const start = quiet ? alpha(ink, quietShare(rgbaValues(ink)[3] ?? 1)) : ink;
  return nearestHeld(start, groundsUnder(theme, on), resolveContrast(theme.contrast)[as]);
}
