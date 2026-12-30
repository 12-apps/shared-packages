import { alpha, getLuminance, isReadable, linearRgb } from './color';
import type { UiContrast } from './contrast.core';
import { type MovedGrounds, rgbaValues, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './absolute-ink.core';
import { LIGHT_TEXT_PRIMARY } from './ink-over';
import { allShades, firstAnswer } from './lightness';
import { remember } from './remember';

/**
 * A FILL AND THE INK ON IT, CALCULATED FROM THE THEME'S TWO NUMBERS (FUT-8028).
 *
 * The one rule, for rest, hover and pressed alike: the ink reads on the fill at `text`, and the
 * fill stands on every ground behind it at `nonText`. A pair as typed that holds both is painted
 * as typed; any other is calculated until both hold: one ink for the three states, and the shade
 * nearest to the typed one, lighter or darker, that holds under it. A host that wants a pale brand
 * left alone on its page declares `nonText: 1`.
 *
 * An ink the HOST states is kept: the fill moves under it alone, and another ink is tried only where
 * no shade holds. An ink nobody stated (the package's own, or one derived from the fill) is one of
 * several: the pair nearest to the typed one wins. Who typed it is told (`inkStated`), never guessed.
 *
 * `main` is ink on the page too (a link, a tab's label), so a fill that has to move keeps, where a
 * pair allows it, what the typed one read there up to `text`.
 *
 * On one opaque ground a pair exists for as long as the numbers allow one. Where none does (the far
 * stops of a gradient, a strict pair of numbers on a mid-grey page) the text comes first and the
 * fill stands as well as it can.
 */
type PairContrast = Pick<UiContrast, 'text' | 'nonText'>;

/**
 * The smallest shift read as a change of state, as a distance in OKLab. MUI's
 * own quietest hover, its light `error` (`#d32f2f` to `#c62828`), is 0.030.
 */
const VISIBLE_SHIFT = 0.03;

type Lab = readonly [number, number, number];

const labs = remember<Lab>(5000);

const oklab = (color: string): Lab =>
  labs(color, () => {
    const [r, g, b] = linearRgb(rgbaValues(color));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  });

/** How far apart two colours look. */
const distance = (one: string, other: string): number => {
  const [a, b] = [oklab(one), oklab(other)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** Near black a cube root is steep: one channel up from it is over {@link VISIBLE_SHIFT} away, and nobody sees it. So a channel moves by this much too. */
const VISIBLE_CHANNELS = 10;

/** Whether `other` is seen as a change of state from `rest`. */
const shows = (rest: string, other: string): boolean => {
  if (distance(rest, other) < VISIBLE_SHIFT) return false;
  const [from, to] = [rgbaValues(rest), rgbaValues(other)];
  return [0, 1, 2].some((i) => Math.abs((from[i] ?? 0) - (to[i] ?? 0)) >= VISIBLE_CHANNELS);
};

/** The one of `shades` nearest to `from`; the first of two as near. */
const nearestIn = (shades: readonly string[], from: string): string | undefined => {
  const [first, ...rest] = shades.map((shade) => ({ shade, away: distance(shade, from) }));
  return first && rest.reduce((a, b) => (b.away < a.away ? b : a), first).shade;
};

type Holds = (shade: string) => boolean;

const both = (one: Holds, other: Holds): Holds => (shade) => one(shade) && other(shade);

/**
 * Whether a shade lies on the side of every ground that `rest` lies on: a change of state never crosses the page.
 * On a mid-tone page a dark fill has shades that hold at the other end too, and a hover there went from navy to white.
 */
const besideOf = (rest: string, grounds: readonly string[]): Holds => {
  const from = getLuminance(rest);
  const levels = grounds.filter(isReadable).map((ground) => getLuminance(ground));
  return (shade) => levels.every((level) => (from - level) * (getLuminance(shade) - level) >= 0);
};

/** `typed` where it holds, else the nearest shade of it that does. */
const nearestShade = (typed: string, holds: Holds): string | undefined => allShades(typed).find(holds);

/** What a shade reads on the ground it stands on worst. */
const standOn = (grounds: readonly string[], shade: string): number => worstRatio(shade, grounds, Infinity);

const readsAt = (ink: string, shade: string, text: number): boolean => worstRatio(ink, [shade], text) >= text;

interface Choice {
  ink: string;
  /** A shade for each of the colours typed, one for one. */
  shades: readonly string[];
}

const farthest = ({ shades }: Choice, typed: readonly string[]): number => Math.max(...shades.map((shade, i) => distance(shade, typed[i] ?? shade)));

/** The choice nearest to what was typed; an ink earlier in the order wins a difference nobody sees. */
const nearestOf = (choices: readonly Choice[], typed: readonly string[]): Choice | undefined => {
  const least = Math.min(...choices.map((choice) => farthest(choice, typed)));
  return choices.find((choice) => farthest(choice, typed) < least + VISIBLE_SHIFT);
};

/** For each of `inks`, its shade of every colour typed; an ink that has none for one of them is no choice. */
const choicesOf = (inks: readonly string[], typed: readonly string[], shadeUnder: (ink: string, color: string, i: number) => string | undefined): Choice[] =>
  inks.flatMap((ink) => {
    const shades = typed.flatMap((color, i) => shadeUnder(ink, color, i) ?? []);
    return shades.length === typed.length ? [{ ink, shades }] : [];
  });

/** No pair holds both numbers: the text first, then the shade that stands best. */
const bestOf = (inks: readonly string[], typed: readonly string[], grounds: readonly string[], text: number): Choice => {
  const ladders = typed.map((color) => allShades(color).map((shade) => ({ shade, stand: standOn(grounds, shade) })));
  const under = inks.map((ink) => {
    const best = ladders.map((ladder) =>
      ladder
        .map((step) => ({ ...step, ratio: Math.min(text, worstRatio(ink, [step.shade], text)) }))
        .reduce((a, b) => (b.ratio > a.ratio || (b.ratio === a.ratio && b.stand > a.stand) ? b : a)));
    return { ink, shades: best.map(({ shade }) => shade), ratio: Math.min(...best.map(({ ratio }) => ratio)), stand: Math.min(...best.map(({ stand }) => stand)) };
  });
  return under.reduce((a, b) => (b.ratio > a.ratio || (b.ratio === a.ratio && b.stand > a.stand) ? b : a));
};

/** The two ends a host re-tinted (`palette.common`), where it did. */
export interface Ends {
  white?: string;
  black?: string;
}

/** The ink of a pair as typed, and whether the HOST stated it: the package's own default, or one derived from the fill, is not its word. */
export interface TypedInk {
  contrastText: string;
  inkStated: boolean;
}

/** The inks to try: the one typed for the pair, the theme's own two, and the two ends of the scale. */
const inksFrom = (incumbent: string, { white, black }: Ends = {}): string[] => {
  const [light, dark] = [white && isReadable(white) ? white : LIGHT_TEXT_PRIMARY, black && isReadable(black) ? black : ABSOLUTE_INK.black];
  return [...new Set([incumbent, light, alpha(dark, 0.87), dark, ABSOLUTE_INK.white, ABSOLUTE_INK.black])];
};

/** The inks in the order they are tried: one the host stated alone, then all of them. */
const turnsOf = ({ contrastText, inkStated }: TypedInk, ends?: Ends): string[][] => {
  const all = inksFrom(contrastText, ends);
  return inkStated ? [[contrastText], all] : [all];
};

/** An answer is handed to every caller that asks the same, so none of them can change it. */
const frozen = <T>(answer: T): T => {
  Object.values(answer ?? {}).forEach(Object.freeze);
  return Object.freeze(answer);
};

const results = remember<unknown>(2000);
const remembered = <T>(key: readonly unknown[], calculate: () => T): T => results(JSON.stringify(key), () => frozen(calculate())) as T;

const holdsUnder = (ink: string, grounds: readonly string[], { text, nonText }: PairContrast): Holds => (shade) =>
  standOn(grounds, shade) >= nonText && readsAt(ink, shade, text);

/**
 * The one ink of `typed` and each of them in the shade that holds under it: as typed where they hold, however little
 * room a hover is left (a neutral on a dark page keeps its ink). A solid is one colour and a gradient its stops, by the
 * same rule, so a role drawn both ways carries one ink. Nothing where no pair holds both numbers.
 */
const pairOf = (typed: readonly string[], incumbent: TypedInk, grounds: readonly string[], ratios: PairContrast, ends?: Ends): Choice | undefined => {
  if (typed.every(holdsUnder(incumbent.contrastText, grounds, ratios))) return { ink: incumbent.contrastText, shades: [...typed] };
  /** Every shade of a colour that holds under an ink, the nearest first: the room its hover has. */
  const rooms = remember<string[]>(Infinity);
  const roomUnder = (ink: string, color: string): string[] => rooms(`${ink} ${color}`, () => allShades(color).filter(holdsUnder(ink, grounds, ratios)));
  // First an ink that holds rest and a hover that shows, then one that holds the rest alone.
  const turns = turnsOf(incumbent, ends);
  // Under a stated ink alone a fill never reads less on the page than it did: another ink answers first.
  const asks = turns.flatMap((inks, i) =>
    [true, false].flatMap((withHover) => (i < turns.length - 1 ? [ratios.text] : [ratios.text, 0]).map((most) => ({ inks, withHover, most }))));
  return firstAnswer(asks, ({ inks, withHover, most }) =>
    nearestOf(choicesOf(inks, typed, (ink, color) => {
      const [room, stand] = [roomUnder(ink, color), Math.min(most, standOn(grounds, color))];
      return room.find((shade) => standOn(grounds, shade) >= stand && (!withHover || room.some((hover) => shows(shade, hover))));
    }), typed));
};

export interface HeldStops {
  readonly ink: string;
  readonly fills: readonly string[];
}

/** The one ink of `typed` (a gradient's stops) and each stop in the shade that holds under it ({@link pairOf}). */
export const heldStops = (typed: readonly string[], incumbent: TypedInk, grounds: readonly string[], ratios: PairContrast, ends?: Ends): HeldStops =>
  remembered(['stops', typed, incumbent, grounds, ratios, ends], () => {
    const { contrastText } = incumbent;
    if (!typed.every(isReadable)) return { ink: contrastText, fills: [...typed] };
    const { ink, shades } = pairOf(typed, incumbent, grounds, ratios, ends) ?? bestOf(inksFrom(contrastText, ends), typed, grounds, ratios.text);
    return { ink, fills: shades };
  });

/** A role as typed: the solid at rest, the shade MUI hovers it on, the ink, and the hover a host stated. */
export interface TypedRole extends TypedInk {
  main: string;
  dark: string;
  hover?: string;
}

export interface HeldSolid {
  readonly main: string;
  readonly contrastText: string;
  readonly hover: string;
  /** Of a solved role alone: the edge its fill has to draw to be seen on the grounds asked for, `null` where it needs none. */
  readonly outline?: string | null;
}

const solid = (role: TypedRole, grounds: readonly string[], ratios: PairContrast, ends?: Ends): HeldSolid => {
  /**
   * The hovered fill: the one stated, else `dark`, else the nearest shade to it, else the nearest to `rest`;
   * each holds both numbers and shows, and a calculated one stays on the rest's side of the page. Under a rest that moved, `dark` is taken as typed or not at all, and a step
   * of the rest is its own hover. Where nothing shows, the farthest one.
   */
  const hoverOf = (ink: string, rest: string): string => {
    const holds = holdsUnder(ink, grounds, ratios);
    const fits: Holds = (shade) => holds(shade) && shows(rest, shade);
    const asTyped = [role.hover, role.dark].find((shade) => shade !== undefined && isReadable(shade) && fits(shade));
    if (asTyped) return asTyped;
    const beside = besideOf(rest, grounds);
    const darker = rest === role.main && isReadable(role.dark) ? nearestShade(role.dark, both(fits, beside)) : undefined;
    if (darker) return darker;
    const room = allShades(role.main).filter(both(holds, beside));
    return nearestIn(room.filter((shade) => shows(rest, shade)), rest) ?? room.reduce((a, b) => (distance(b, rest) > distance(a, rest) ? b : a), rest);
  };
  const chosen = pairOf([role.main], role, grounds, ratios, ends);
  if (chosen) {
    const [main = role.main] = chosen.shades;
    return { main, contrastText: chosen.ink, hover: hoverOf(chosen.ink, main) };
  }
  const { ink, shades: [rest = role.main] } = bestOf(inksFrom(role.contrastText, ends), [role.main], grounds, ratios.text);
  // With no pair that holds there is no shade for a hover either: the rest stands best already.
  return { main: rest, contrastText: ink, hover: rest };
};

/** The three states of a solid typed as `role`: its fill, the ink on it, and the fill a hover or a press paints. */
export const heldSolid = (role: TypedRole, grounds: readonly string[], { text, nonText }: PairContrast, ends?: Ends): HeldSolid =>
  remembered(['solid', role.main, role.dark, role.contrastText, role.inkStated, role.hover, grounds, text, nonText, ends], () => {
    if (!isReadable(role.main)) return { main: role.main, contrastText: role.contrastText, hover: role.hover ?? role.dark };
    return solid(role, grounds, { text, nonText }, ends);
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
export const solidOver = (role: TypedRole, held: HeldSolid, moved: MovedGrounds, { text, nonText }: PairContrast, ends?: Ends): HeldSolid =>
  remembered<HeldSolid | null>(['over', role.main, role.dark, role.contrastText, role.inkStated, held, moved.grounds, moved.typedOn, text, nonText, ends], () => {
    const typed = [role.main, role.dark];
    if (![...typed, held.main, held.hover, ...moved.grounds, ...moved.typedOn].every(isReadable)) return null;
    const [restSinks, darkSinks] = [sinksUnder(role.main, moved, nonText), sinksUnder(role.dark, moved, nonText)];
    const hoverSinks: Holds = (fill) => restSinks(fill) || darkSinks(fill);
    if (!restSinks(held.main) && !hoverSinks(held.hover)) return null;
    const near = firstAnswer(turnsOf(role, ends), (inks) =>
      nearestOf(inks.flatMap((ink) => {
        const rest = nearestShade(role.main, (shade) => readsAt(ink, shade, text) && !restSinks(shade));
        const fits: Holds = (shade) => rest !== undefined && readsAt(ink, shade, text) && !hoverSinks(shade) && shows(rest, shade);
        const hover = fits(held.hover) ? held.hover : rest && nearestShade(role.dark, both(fits, besideOf(rest, moved.grounds)));
        return rest && hover ? [{ ink, shades: [rest, hover] }] : [];
      }), typed));
    const [rest, hover] = near?.shades ?? [];
    return near && rest && hover ? { main: rest, contrastText: near.ink, hover } : null;
  }) ?? held;

/**
 * {@link solidOver} for the stops of a gradient: `held`, the page's answer for `typed`, unless one of its stops sinks into
 * the surface it lies on under the typed one. Then one ink again, over the nearest shade of each stop that does not.
 * Stops have no hover to judge, and a solid is judged with its own: on such a surface the two may take different inks.
 */
export const stopsOver = (typed: readonly string[], incumbent: TypedInk, held: HeldStops, moved: MovedGrounds, ratios: PairContrast, ends?: Ends): HeldStops =>
  remembered<HeldStops | null>(['stops over', typed, incumbent, held, moved.grounds, moved.typedOn, ratios, ends], () => {
    if (![...typed, ...held.fills, ...moved.grounds, ...moved.typedOn].every(isReadable)) return null;
    const sinks = typed.map((stop) => sinksUnder(stop, moved, ratios.nonText));
    if (!held.fills.some((fill, i) => sinks[i]?.(fill))) return null;
    const near = firstAnswer(turnsOf(incumbent, ends), (inks) =>
      nearestOf(choicesOf(inks, typed, (ink, stop, i) => nearestShade(stop, (shade) => readsAt(ink, shade, ratios.text) && !sinks[i]?.(shade))), typed));
    return near ? { ink: near.ink, fills: near.shades } : null;
  }) ?? held;
