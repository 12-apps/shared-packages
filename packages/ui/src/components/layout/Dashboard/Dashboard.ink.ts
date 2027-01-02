import { maybeOver } from '../../../tokens/role-paint';
import { statedMark } from '../../../tokens/words-on-fill';

type InkTheme = Parameters<typeof statedMark>[0];
type Layers = NonNullable<Parameters<typeof statedMark>[2]>;

/**
 * The ink of a button that is only its icon, given by `mark` for the layers over what the dashboard stands on: one that
 * shows on the button's `rest` ground and on the `pointed` one that takes its place, or, where no shade does, at rest.
 */
export const triggerMark = (theme: InkTheme, mark: (over: Layers) => string, pointed: string, rest?: string): string => {
  const still = rest === undefined ? [] : [rest];
  const both = mark([rest === undefined ? maybeOver(pointed) : [rest, pointed]]);
  return statedMark(theme, both, still) === both ? both : mark(still);
};

/**
 * The ink of the same button under the pointer: {@link triggerMark} where it shows there too, else one of its own, held on
 * the `pointed` ground and, for a touch screen that paints none, without it.
 */
export const pointedMark = (theme: InkTheme, mark: (over: Layers) => string, pointed: string, rest?: string): string => {
  const ink = triggerMark(theme, mark, pointed, rest);
  const there = [maybeOver(pointed)];
  return statedMark(theme, ink, there) === ink ? ink : mark(there);
};
