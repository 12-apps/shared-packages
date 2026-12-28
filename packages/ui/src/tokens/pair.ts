import { alpha, darken, decomposeColor, lighten } from './color';
import type { UiContrast } from './contrast.core';
import { linearRgb } from './exact-luminance';
import { type MovedGrounds, rgbaValues, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { LIGHT_TEXT_PRIMARY } from './ink-over';

/**
 * A FILL AND THE INK ON IT, CALCULATED FROM THE THEME'S TWO NUMBERS (FUT-8028).
 *
 * The one rule, for rest, hover and pressed alike: the ink reads on the fill at `text`, and the
 * fill stands on every ground behind it at `nonText`. A pair as typed that holds both is painted
 * as typed; any other is calculated until both hold: one ink for the three states, and the shade
 * nearest to the typed one, lighter or darker, that holds under it. A host that wants a pale brand
 * left alone on its page declares `nonText: 1`.
 *
 * `main` is ink on the page too (a link, a tab's label), so a fill that has to move keeps, where a
 * pair allows it, what the typed one read there up to `text`.
 *
 * On one opaque ground a pair exists for as long as the numbers allow one. Where none does (the far
 * stops of a gradient, a strict pair of numbers on a mid-grey page) the text comes first and the
 * fill stands as well as it can.
 */
export type PairContrast = Pick<UiContrast, 'text' | 'nonText'>;

/**
 * The smallest shift read as a change of state, as a distance in OKLab. MUI's
 * own quietest hover, its light `error` (`#d32f2f` to `#c62828`), is 0.030.
 */
const VISIBLE_SHIFT = 0.03;

/** Steps to each end of the walk: 4% each, and one channel each where the wide ones miss the room there is. */
const WALKS = [25, 255] as const;

type Lab = readonly [number, number, number];

const oklab = (color: string): Lab => {
  const [r, g, b] = linearRgb(rgbaValues(color));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const distance = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A colour a calculation can read; `var(--x)` is not one, and is painted as typed. */
const isReadable = (color: string): boolean => {
  try {
    return decomposeColor(color).values.every((value) => Number.isFinite(value));
  } catch {
    return false;
  }
};

interface Shade {
  color: string;
  lab: Lab;
  /** How far it is from the typed colour. */
  away: number;
  /** What it reads on the ground it stands on worst. */
  stand: number;
}

interface Room {
  grounds: readonly string[];
  ratios: PairContrast;
}

const shadeOf = (color: string, from: Lab, grounds: readonly string[]): Shade => {
  const lab = oklab(color);
  return { color, lab, away: distance(lab, from), stand: worstRatio(color, grounds, Infinity) };
};

/** `typed` and every step of it to white and to black, the nearest first. */
const shadesOf = (typed: string, steps: number, grounds: readonly string[]): Shade[] => {
  const from = oklab(typed);
  const walk = Array.from({ length: steps }, (_, i) => (i + 1) / steps);
  const colors = [typed, ...walk.flatMap((step) => [lighten(typed, step), darken(typed, step)])];
  return colors.map((color) => shadeOf(color, from, grounds)).sort((a, b) => a.away - b.away);
};

const readsAt = (ink: string, { color }: Shade, text: number): boolean => worstRatio(ink, [color], text) >= text;

/** The shades of `among` that hold both numbers under `ink`. */
const holding = (ink: string, among: readonly Shade[], { text, nonText }: PairContrast): Shade[] =>
  among.filter((shade) => shade.stand >= nonText && readsAt(ink, shade, text));

interface Choice {
  ink: string;
  shades: Shade[];
}

const farthest = ({ shades }: Choice): number => Math.max(...shades.map(({ away }) => away));

/** The choice nearest to what was typed; an ink earlier in the order wins a difference nobody sees. */
const nearestOf = (choices: readonly Choice[]): Choice | undefined => {
  const least = Math.min(...choices.map(farthest));
  return choices.find((choice) => farthest(choice) < least + VISIBLE_SHIFT);
};

/** No pair holds both numbers: the text first, then the shade that stands best. */
const bestOf = (inks: readonly string[], ladders: readonly Shade[][], { text }: PairContrast): Choice => {
  const under = inks.map((ink) => {
    const shades = ladders.map((ladder) => {
      const read = ladder.map((shade) => ({ shade, ratio: Math.min(text, worstRatio(ink, [shade.color], text)) }));
      const top = Math.max(...read.map(({ ratio }) => ratio));
      return read.filter(({ ratio }) => ratio === top).reduce((a, b) => (b.shade.stand > a.shade.stand ? b : a));
    });
    return { ink, shades: shades.map(({ shade }) => shade), ratio: Math.min(...shades.map(({ ratio }) => ratio)), stand: Math.min(...shades.map(({ shade }) => shade.stand)) };
  });
  return under.reduce((a, b) => (b.ratio > a.ratio || (b.ratio === a.ratio && b.stand > a.stand) ? b : a));
};

/** The inks to try: the one stated for the pair, the theme's own two, and the two ends of the scale. */
export const inksFrom = (incumbent: string, { white, black }: { white?: string; black?: string } = {}): string[] => {
  const [light, dark] = [white && isReadable(white) ? white : LIGHT_TEXT_PRIMARY, black && isReadable(black) ? black : ABSOLUTE_INK.black];
  return [...new Set([incumbent, light, alpha(dark, 0.87), dark, ABSOLUTE_INK.white, ABSOLUTE_INK.black])];
};

const RESULTS = new Map<string, unknown>();
const RESULTS_KEPT = 2000;

/** A style function asks for the same pair on every render, so each answer is kept. */
const remembered = <T>(key: readonly unknown[], calculate: () => T): T => {
  const name = JSON.stringify(key);
  if (!RESULTS.has(name)) {
    if (RESULTS.size >= RESULTS_KEPT) RESULTS.clear();
    RESULTS.set(name, calculate());
  }
  return RESULTS.get(name) as T;
};

/** The two ends a host re-tinted (`palette.common`), where it did. */
export interface Ends {
  white?: string;
  black?: string;
}

export interface HeldStops {
  ink: string;
  fills: string[];
}

/** The one ink of `typed` (a gradient's stops) and each stop in the shade that holds under it. */
export const heldStops = (typed: readonly string[], incumbent: string, grounds: readonly string[], ratios: PairContrast, ends?: Ends): HeldStops =>
  remembered(['stops', typed, incumbent, grounds, ratios, ends], () => {
    if (!typed.every(isReadable)) return { ink: incumbent, fills: [...typed] };
    const [inks, under] = [inksFrom(incumbent, ends), grounds.filter(isReadable)];
    const paint = ({ ink, shades }: Choice): HeldStops => ({ ink, fills: shades.map(({ color }) => color) });
    const laddersAt = (steps: number) => typed.map((fill) => shadesOf(fill, steps, under));
    // A surface stands on nothing here, and the marks lying on it lose by a wide step: it stops at the nearest shade.
    for (const steps of under.length ? WALKS : WALKS.slice(1)) {
      const ladders = laddersAt(steps);
      const choices = inks.flatMap((ink) => {
        const nearest = ladders.map((ladder) => holding(ink, ladder, ratios)[0]);
        return nearest.every((shade) => shade !== undefined) ? [{ ink, shades: nearest }] : [];
      });
      // The stated ink wins a difference nobody sees; among the others the nearest is taken as it is, so a stop that holds stays as typed.
      const near = nearestOf(choices);
      const chosen = near?.ink === incumbent ? near : [...choices].sort((a, b) => farthest(a) - farthest(b))[0];
      if (chosen) return paint(chosen);
    }
    return paint(bestOf(inks, laddersAt(WALKS[1]), ratios));
  });

/** A role as typed: the solid at rest, the shade MUI hovers it on, and the hover a host stated. */
export interface TypedRole {
  main: string;
  dark: string;
  contrastText: string;
  hover?: string;
}

export interface HeldSolid {
  main: string;
  contrastText: string;
  hover: string;
}

const shows = (rest: Shade, other: Shade): boolean => distance(rest.lab, other.lab) >= VISIBLE_SHIFT;

/**
 * The hovered fill: the one stated, else `dark`, else the nearest shade to it, else the nearest to `rest`;
 * each holds both numbers and shows. Under a rest that moved, `dark` is taken as typed or not at all: a
 * navy `dark` lightened until it stands is a grey beside its button, and a step of the rest keeps the hue.
 */
const hoverOf = (role: TypedRole, ink: string, rest: Shade, fills: readonly Shade[], room: Room): string => {
  const near = (typed: string | undefined): Shade[] => (typed && isReadable(typed) ? holding(ink, shadesOf(typed, WALKS[0], room.grounds), room.ratios) : []);
  const stated = near(role.hover).filter(({ color }) => color === role.hover);
  const darker = near(role.dark).filter(({ color }) => rest.color === role.main || color === role.dark);
  const shown = [...stated, ...darker].find((shade) => shows(rest, shade));
  if (shown) return shown.color;
  const apart = [...fills].sort((a, b) => distance(a.lab, rest.lab) - distance(b.lab, rest.lab));
  return (apart.find((shade) => shows(rest, shade)) ?? apart[apart.length - 1] ?? rest).color;
};

/** With no pair that holds: a hover that shows and stands no worse than the rest does, or the rest itself. */
const hoverAtBest = (ink: string, rest: Shade, ladder: readonly Shade[], { text }: PairContrast): string =>
  ladder.filter((shade) => shade.stand >= rest.stand && readsAt(ink, shade, text)).find((shade) => shows(rest, shade))?.color ?? rest.color;

const solid = (role: TypedRole, room: Room, ends?: Ends): HeldSolid => {
  const inks = inksFrom(role.contrastText, ends);
  const extra = [role.hover, role.dark].flatMap((shade) => (shade && isReadable(shade) ? [shadeOf(shade, oklab(role.main), room.grounds)] : []));
  const paint = (ink: string, rest: Shade, hover: string): HeldSolid => ({ main: rest.color, contrastText: ink, hover });
  // First an ink that holds rest and a hover that shows, then one that holds the rest alone.
  const choicesAt = (ladder: readonly Shade[], withHover: boolean, stand: number): Choice[] =>
    inks.flatMap((ink) => {
      const fills = holding(ink, ladder, room.ratios).filter((shade) => shade.stand >= stand);
      const others = withHover ? [...holding(ink, extra, room.ratios), ...fills] : [];
      const rest = withHover ? fills.find((fill) => others.some((other) => shows(fill, other))) : fills[0];
      return rest ? [{ ink, shades: [rest] }] : [];
    });
  const [coarse, ladder] = WALKS.map((steps) => shadesOf(role.main, steps, room.grounds)) as [Shade[], Shade[]];
  // As typed where it holds, however little room its hover is left: a neutral on a dark page keeps its ink.
  const typed = holding(role.contrastText, coarse.slice(0, 1), room.ratios)[0];
  if (typed) return paint(role.contrastText, typed, hoverOf(role, role.contrastText, typed, holding(role.contrastText, ladder, room.ratios), room));
  const asText = Math.min(room.ratios.text, worstRatio(role.main, room.grounds, Infinity));
  const tries = ([[true, asText], [true, 0], [false, asText], [false, 0]] as const).flatMap(([withHover, stand]) =>
    [coarse, ladder].map((walk) => ({ walk, withHover, stand })));
  for (const { walk, withHover, stand } of tries) {
    const chosen = nearestOf(choicesAt(walk, withHover, stand));
    const rest = chosen?.shades[0];
    if (chosen && rest) return paint(chosen.ink, rest, hoverOf(role, chosen.ink, rest, holding(chosen.ink, walk, room.ratios), room));
  }
  const { ink, shades: [rest = ladder[0] as Shade] } = bestOf(inks, [ladder], room.ratios);
  return paint(ink, rest, hoverAtBest(ink, rest, ladder, room.ratios));
};

/** The three states of a solid typed as `role`: its fill, the ink on it, and the fill a hover or a press paints. */
export const heldSolid = (role: TypedRole, grounds: readonly string[], ratios: PairContrast, ends?: Ends): HeldSolid =>
  remembered(['solid', role.main, role.dark, role.contrastText, role.hover, grounds, ratios.text, ratios.nonText, ends], () => {
    if (!isReadable(role.main)) return { main: role.main, contrastText: role.contrastText, hover: role.hover ?? role.dark };
    return solid(role, { grounds: grounds.filter(isReadable), ratios }, ends);
  });

/** `typed` as it stood on the grounds a surface painted, and whether a fill sinks under it there: below `nonText`, and lower. */
const sinksUnder = (typed: string, { grounds, typedOn }: MovedGrounds, nonText: number): ((fill: string) => boolean) => {
  const was = grounds.map((ground, i) => worstRatio(typed, [typedOn[i] ?? ground], nonText));
  return (fill) => grounds.some((ground, i) => {
    const now = worstRatio(fill, [ground], nonText);
    return now < nonText && now < (was[i] ?? 1);
  });
};

/**
 * `held`, the page's answer for `role`, on grounds a surface painted (a Box filled with a role): as it is unless its
 * rest or its hover sinks there under the typed one. Then the pair nearest to the typed one, rest and hover judged
 * together: a page's pair with a dark ink hovers lighter, where a lighter fill can be the Box's own shade. A hover
 * sinks under the typed rest too: a violet that stands on an inverse Box is not to go down into it when pointed at.
 */
export const solidOver = (role: TypedRole, held: HeldSolid, moved: MovedGrounds, ratios: PairContrast, ends?: Ends): HeldSolid =>
  remembered(['over', role.main, role.dark, role.contrastText, held, moved.grounds, moved.typedOn, ratios.text, ratios.nonText, ends], () => {
    if (![role.main, role.dark, held.main, held.hover, ...moved.grounds, ...moved.typedOn].every(isReadable)) return held;
    const [restSinks, darkSinks] = [role.main, role.dark].map((typed) => sinksUnder(typed, moved, ratios.nonText)) as [(fill: string) => boolean, (fill: string) => boolean];
    const hoverSinks = (fill: string): boolean => restSinks(fill) || darkSinks(fill);
    if (!restSinks(held.main) && !hoverSinks(held.hover)) return held;
    const own = shadeOf(held.hover, oklab(held.hover), moved.grounds);
    const [rests, hovers] = [role.main, role.dark].map((typed) => shadesOf(typed, WALKS[1], moved.grounds)) as [Shade[], Shade[]];
    const choices = inksFrom(role.contrastText, ends).flatMap((ink) => {
      const rest = rests.find((shade) => readsAt(ink, shade, ratios.text) && !restSinks(shade.color));
      const hover = rest && [own, ...hovers].find((shade) => readsAt(ink, shade, ratios.text) && !hoverSinks(shade.color) && shows(rest, shade));
      return hover ? [{ ink, shades: [rest, hover] }] : [];
    });
    const near = nearestOf(choices);
    const [rest, hover] = near?.shades ?? [];
    return near && rest && hover ? { main: rest.color, contrastText: near.ink, hover: hover.color } : held;
  });

/**
 * {@link solidOver} for the stops of a gradient: `held`, the page's answer for `typed`, unless one of its stops sinks into
 * the surface it lies on under the typed one. Then one ink again, over the nearest shade of each stop that does not.
 */
export const stopsOver = (typed: readonly string[], incumbent: string, held: HeldStops, moved: MovedGrounds, ratios: PairContrast, ends?: Ends): HeldStops =>
  remembered(['stops over', typed, incumbent, held, moved.grounds, moved.typedOn, ratios, ends], () => {
    if (![...typed, ...held.fills, ...moved.grounds, ...moved.typedOn].every(isReadable)) return held;
    const sinks = typed.map((stop) => sinksUnder(stop, moved, ratios.nonText));
    if (!held.fills.some((fill, i) => sinks[i]?.(fill))) return held;
    const ladders = typed.map((stop, i) => shadesOf(stop, WALKS[1], moved.grounds).filter(({ color }) => !sinks[i]?.(color)));
    const choices = inksFrom(incumbent, ends).flatMap((ink) => {
      const shades = ladders.map((ladder) => ladder.find((shade) => readsAt(ink, shade, ratios.text)));
      return shades.every((shade) => shade !== undefined) ? [{ ink, shades }] : [];
    });
    const near = nearestOf(choices);
    return near ? { ink: near.ink, fills: near.shades.map(({ color }) => color) } : held;
  });
