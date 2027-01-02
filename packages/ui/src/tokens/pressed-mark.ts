import { isReadable } from './color';
import { worstRatio } from './hold-contrast';
import { stepsOf } from './lightness';

/** How far a press takes a colour from the one it rests in, as a ratio; 1 where either cannot be read. */
export const stepBetween = (rest: string, pressed: string): number => worstRatio(pressed, [rest], 1);

/** The change a press shows where no shade is stated for it, or the stated one is lost: one the eye sees on a mark a few pixels wide. */
export const PRESSED_STEP = 1.5;

/**
 * THE SHADE OF A MARK WITH NO WORD ON IT (a dot, a disc) WHILE IT IS POINTED AT OR PRESSED, where the shade the theme states
 * for that, held on the ground, lands on the one it rests in and nobody sees the press.
 *
 * It is the nearest shade of `rest`, lighter or darker, that is `step` away from it: the one of the two that reads better on
 * the worst of `grounds`. `stepUntilHeld` walks to one end only, and to a number on the ground; this walks both ways, from the
 * mark itself. A colour no ratio is read from stays as it is.
 */
export const pressedMark = (rest: string, step: number, grounds: readonly string[]): string => {
  if (!isReadable(rest)) return rest;
  const read = (shade: string): number => worstRatio(shade, grounds, 1);
  const sides = (['darker', 'lighter'] as const).flatMap((toward) => stepsOf(rest, toward).find((shade) => stepBetween(rest, shade) >= step) ?? []);
  return sides.sort((one, other) => read(other) - read(one))[0] ?? rest;
};
