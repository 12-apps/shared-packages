import { ABSOLUTE_INK } from './absolute-ink.core';
import { resolveContrast } from './contrast.core';
import { alpha } from './color';
import { glassOf } from './glass';
import { rgbaValues, worstRatio } from './hold-contrast';
import type { InkTheme } from './ink-for';
import { fillOf, gradientSeen, groundPainted, numberPainted, type Paints } from './painted-ground';
import { remember } from './remember';

const colours = remember<string>(40);
const parts = remember<number>(40);

const INKS = [ABSOLUTE_INK.white, ABSOLUTE_INK.black];

/** How much of its number the best ink keeps over a field that paints `states`: a label on the fill and on the tints, and the value on the tints of each state. */
interface Reads {
  halves: number;
  value: readonly number[];
}

const readOver = (theme: InkTheme, states: Paints): Reads => {
  const min = resolveContrast(theme.contrast)[numberPainted(theme, states)];
  const least = (ink: string, grounds: readonly string[]): number => worstRatio(ink, grounds, min) / min;
  const each = states.map((tints) => groundPainted(theme, [tints]));
  const inside = each.flat();
  const halves = Math.max(...INKS.map((ink) => least(ink, [...groundPainted(theme), ...inside])));
  const word = least(ABSOLUTE_INK.white, inside) > least(ABSOLUTE_INK.black, inside) ? ABSOLUTE_INK.white : ABSOLUTE_INK.black;
  return { halves, value: each.map((grounds) => least(word, grounds)) };
};

/**
 * The first of `choices` that leaves an ink its number on both halves, else the one that leaves the best ink the most. That one
 * takes the value lower in no state than the first does, unless the `label` comes first.
 */
const givingWay = <T>(theme: InkTheme, choices: readonly [T, ...T[]], states: (choice: T) => Paints, first?: 'label'): T => {
  const [typed, ...others] = choices;
  const own = readOver(theme, states(typed));
  let best = { choice: typed, ...own };
  for (const choice of others) {
    if (best.halves >= 1) break;
    const next = readOver(theme, states(choice));
    const keeps = first === 'label' || next.value.every((reads, state) => reads >= Math.min(1, own.value[state] ?? 0));
    if (next.halves >= 1 || (next.halves > best.halves && keeps)) best = { choice, ...next };
  }
  return best.choice;
};

/**
 * THE COLOUR A FIELD LETS A FILL THROUGH (FUT-8240): its own `colour`, laid at each of `shares` in the states of the field.
 *
 * A field's label stands half on the fill of the `Box` around and half on the tint over it. The tint can take the field
 * so far from a middle fill that no ink reads on both halves. The fill is painted as typed, so there the tint gives way:
 * it is of the absolute that leaves an ink its number. Where none does it is the one that leaves the best ink the most, and
 * never one that takes the value lower in any state than `colour` does. One colour serves every state, so a field does
 * not turn from dark to light as it is focused. On the page, and wherever an ink reads, it is `colour`.
 */
export const tintGiving = (theme: InkTheme, colour: string, shares: readonly number[]): string =>
  fillOf(theme)
    ? colours(`${colour}|${shares.join()}`, () => givingWay(theme, [colour, ...INKS], (color) => shares.map((share) => [glassOf({ color, share })])), theme)
    : colour;

/** `colour` at `part` of the share it is painted at. */
export const fainter = (colour: string, part: number): string => (part === 1 ? colour : alpha(colour, (rgbaValues(colour)[3] ?? 1) * part));

const PARTS = Array.from({ length: 100 }, (_, step) => (99 - step) / 100);

/**
 * The part of its tints a field keeps where the colour itself is what it is known by, a pane of paper: all of them wherever an ink reads on both halves, as {@link tintGiving}, else the most that leaves one its number.
 */
export const partGiving = (theme: InkTheme, states: readonly (readonly string[])[]): number =>
  fillOf(theme) ? parts(JSON.stringify(states), () => givingWay(theme, [1, ...PARTS], (part) => states.map((tints) => tints.map((tint) => fainter(tint, part)))), theme) : 1;

/**
 * {@link partGiving} for the two hues of a gradient, on every colour a screen may paint of them. Where no ink has its number
 * on both halves the label comes first: a solved wash is opaque, and all of it would leave the value its number at the cost of the label.
 */
export const huesGiving = (theme: InkTheme, states: readonly (readonly [string, string])[]): number =>
  fillOf(theme) ? parts(`hues ${JSON.stringify(states)}`, () => givingWay(theme, [1, ...PARTS], (part) => states.map(([from, to]) => gradientSeen([fainter(from, part), fainter(to, part)])), 'label'), theme) : 1;
