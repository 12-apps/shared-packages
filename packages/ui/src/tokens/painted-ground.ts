import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, isReadable } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { isTranslucent, paintedOver, rgbaValues, seenOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { inkFor, type InkLayer, type InkTheme, plainSurfaces } from './ink-for';
import { fillAround, isAsTyped } from './page-around';
import { remember } from './remember';
import { type PaintedRole, roleMark, roleWord } from './role-paint';

/**
 * THE GROUND A PART REALLY PAINTS, AND THE INK THAT READS ON IT (FUT-8240).
 *
 * A part that lays a wash of its own under a word, a mark or an edge asks here, with the wash as the function that paints
 * it returns it. An ink held on what lies around the part, and not on the wash over it, is held on a ground no one sees.
 */

/** What a part paints under its ink: the lowest layer first, each as every colour it has (at rest and under the pointer, the stops of a gradient). */
export type Paints = readonly InkLayer[];

/** The fill of the `Box` around, or nothing where the page lies around. */
export const fillOf = (theme: InkTheme): readonly string[] | undefined => (isAsTyped(theme) ? fillAround(theme) : undefined);

/** `paints` as they are seen over `around`, calculated and as a screen cuts them ({@link seenOver}). A colour no ratio can be read from is left out. */
const laidOn = (around: readonly string[], paints: Paints): readonly string[] =>
  paints.reduce<readonly string[]>((under, layer) => {
    const colours = [layer].flat().filter(isReadable);
    return colours.length > 0 ? seenOver(colours, under) : under;
  }, around);

/** The least a screen can lay of a colour: the faint end of a shadow, or a gradient just past one of its stops. */
export const FAINTEST = 1 / 255;

/** A see-through `stop` as light as a gradient of it may be painted: a gradient is dithered, which takes a channel up to a whole level over what is calculated. */
const dithered = (stop: string): string => {
  const [red = 0, green = 0, blue = 0, opacity = 1] = rgbaValues(stop);
  if (opacity <= 0) return stop;
  const [r, g, b] = [red, green, blue].map((channel) => Math.min(255, channel + 1 / opacity));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};

/** The colours beside a `stop` of a gradient that runs to `next`: an opaque one as it is cut just past it. A see-through one is cut where it is laid, so it is only {@link dithered}. */
const besideStop = (stop: string, next: string): readonly string[] => {
  if (isTranslucent(stop)) return [dithered(stop)];
  return [stop, next].every(isReadable) ? seenOver([alpha(next, FAINTEST)], [stop]) : [];
};

/** The colours of a gradient between two stops that an ink over it is held on: each stop, and what a screen may paint beside it. */
export const gradientSeen = ([from, to]: readonly [string, string]): readonly string[] => [...new Set([from, ...besideStop(from, to), to, ...besideStop(to, from)])];

/** Every colour seen under an ink: `paints` at their own alpha over the fill of the `Box` around, or over the theme's plain surfaces. */
export const groundPainted = (theme: InkTheme, paints: Paints = []): readonly string[] => laidOn(fillOf(theme) ?? plainSurfaces(theme), paints);

/** The number an ink on `paints` is held at. Under an opaque paint nothing of the brand around is left, and its words are a text's. */
export const numberPainted = (theme: InkTheme, paints: Paints): ContrastLevel =>
  (fillOf(theme) && paints.flat().every(isTranslucent) ? theme.paintedOn?.as : undefined) ?? 'text';

export interface PaintedInk {
  /** The ink wanted, as the theme gives it. */
  ink: string;
  paints?: Paints;
  /** The colour the part would have without any of this. The answer never reads both under it and under the theme's number, on any of the grounds. */
  typed?: string;
  /** What the ink draws, which says its number: a word on the fill around, unless named. */
  as?: ContrastLevel;
  /** The ink stands half on what the part paints and half on what lies around: a label on its field's edge, the edge itself. */
  straddles?: boolean;
  /** The lowest opacity the whole part fades to, its paint and its ink together. */
  fades?: number;
}

const answers = remember<string>(500);

const calculated = (theme: InkTheme, { ink, paints = [], typed = ink, as, straddles, fades = 1 }: PaintedInk): string => {
  const around = groundPainted(theme);
  const number = as ?? numberPainted(theme, paints);
  const min = resolveContrast(theme.contrast)[number];
  const seen = around.flatMap((bare) => [...(straddles ? [bare] : []), ...laidOn([bare], paints)].map((ground) => ({ bare, ground })));
  const reads = (shade: string, { bare, ground }: { bare: string; ground: string }, share = fades): number => {
    if (share === 1) return worstRatio(shade, [ground], min);
    const faded = (colour: string): string[] => paintedOver([alpha(colour, share)], [bare]);
    return Math.min(...paintedOver([shade], [ground]).flatMap(faded).map((word) => worstRatio(word, faded(ground), min)));
  };
  // Where even the faintest point cannot be held, the part before it fades is still to read no lower than it did.
  const loses = (shade: string): boolean =>
    seen.some((point) => [1, fades].some((share) => reads(shade, point, share) < Math.min(min, reads(typed, point, share))));
  const heldOn = (grounds: readonly string[]): string => {
    if (fades === 1) return inkFor(theme, { ink, on: [grounds], as: number });
    const worst = (shade: string): number => Math.min(...seen.map((point) => reads(shade, point)));
    return worst(ink) >= min ? ink : stepUntilHeld(alpha(ink, 1), worst, min, ABSOLUTE_INK);
  };
  const held = [heldOn(seen.map(({ ground }) => ground)), ...(straddles ? [heldOn(around)] : [])];
  return held.find((shade) => !loses(shade)) ?? typed;
};

/**
 * `ink` on what a part paints, on the page or inside a filled `Box`: itself where it reads on every colour seen under it,
 * else its nearest shade that does. Grounds can be too far apart for one ink. Then it is the first of these that takes no
 * ground under the theme's number and under what `typed` reads there: the best on them all, for one that straddles the best
 * on what lies around, and `typed` itself. Calculated once for a theme.
 */
export const inkOnPaint = (theme: InkTheme, request: PaintedInk): string =>
  isReadable(request.ink) ? answers(JSON.stringify(request), () => calculated(theme, request), theme) : request.ink;

/** `ink` for a word on what a part paints inside a filled `Box`. On the page it is the theme's own answer already, and is returned as it is. */
export const wordOnPaint = (theme: InkTheme, ink: string, paints: Paints, typed?: string): string =>
  fillOf(theme) ? inkOnPaint(theme, { ink, paints, typed }) : ink;

/** `role` as a word on what a part paints inside a filled `Box`, or straight on the fill: never lower than its `main` reads there. */
export const roleWordOnPaint = (theme: InkTheme, role: PaintedRole, paints: Paints = []): string => wordOnPaint(theme, roleWord(role), paints, role.main);

/** `ink` for a label that stands half on what its field paints and half on the fill of the `Box` around. On the page it is returned as it is. */
export const labelOnPaint = (theme: InkTheme, ink: string, paints: Paints, typed?: string): string =>
  fillOf(theme) ? inkOnPaint(theme, { ink, paints, typed, straddles: true }) : ink;

/** `shade` for the edge of a part inside a filled `Box`, which has the fill on one side and what the part `paints` on the other. On the page it is returned as it is. */
export const edgeOnPaint = (theme: InkTheme, shade: string, paints: Paints = [], typed?: string): string =>
  fillOf(theme) ? inkOnPaint(theme, { ink: shade, paints, typed, as: 'nonText', straddles: true }) : shade;

/** `role` as a mark (an icon, a spinner, a bar) on what a part paints inside a filled `Box`, or straight on the fill: never lower than its `main` reads there. */
export const markOnPaint = (theme: InkTheme, role: PaintedRole, paints: Paints = []): string => {
  const mark = roleMark(theme, role);
  return fillOf(theme) ? inkOnPaint(theme, { ink: mark, paints, typed: role.main, as: 'nonText' }) : mark;
};

/** `ink` for a plain mark with no role (the arrow of a select) on what a part paints inside a filled `Box`. On the page it is returned as it is. */
export const iconOnPaint = (theme: InkTheme, ink: string, paints: Paints): string =>
  fillOf(theme) ? inkOnPaint(theme, { ink, paints, as: 'nonText' }) : ink;

interface GivingWash {
  /** The wash of the theme, which stays wherever the ink reads on it. */
  own: string;
  /** How much of white or black is laid in its place. */
  share: number;
  /** The layers under the ink with `wash` among them, the lowest first. */
  paints: (wash: string) => Paints;
  /** The ink drawn over those layers. */
  ink: (paints: Paints) => string;
}

/**
 * The wash under a pointer inside a filled `Box`, where no ink may read both with it and without: `own` where the ink reads
 * at the theme's number for text, else white or black, whichever does, else the one it reads best on. On the page it is `own`.
 */
export const washOnPaint = (theme: InkTheme, { own, share, paints, ink }: GivingWash): string => {
  if (!fillOf(theme)) return own;
  const { text } = resolveContrast(theme.contrast);
  const reads = (wash: string): number => worstRatio(ink(paints(wash)), groundPainted(theme, paints(wash)), text);
  const washes = [own, alpha(ABSOLUTE_INK.white, share), alpha(ABSOLUTE_INK.black, share)];
  return washes.find((wash) => reads(wash) >= text) ?? washes.reduce((best, wash) => (reads(wash) > reads(best) ? wash : best));
};

/** `role` as the line round a part inside a filled `Box`, which lies between the fill and what the part `paints`. */
export const markedEdge = (theme: InkTheme, role: PaintedRole, paints: Paints = []): string => edgeOnPaint(theme, roleMark(theme, role), paints, role.main);
