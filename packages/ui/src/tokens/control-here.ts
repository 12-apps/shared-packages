import { alpha, isReadable } from './color';
import { resolveContrast, type UiContrast } from './contrast.core';
import { absoluteAway, paintedOver, rgbaValues, worstRatio } from './hold-contrast';
import { inkFor, type InkTheme } from './ink-for';
import { ABSOLUTE_INK } from './ink.core';
import { cardFill } from './words-on-fill';

/** What a control with no fill of its own draws: its label, its line, and the washes under them at rest and under the pointer. */
interface QuietControl {
  ink: string;
  edge?: string;
  rest?: string;
  lit: string;
}

/** No wash at all, for a control that rests on what lies around it. */
const BARE = 'rgba(0, 0, 0, 0)';

/**
 * A see-through control as it is drawn on a gradient Card, or nothing anywhere else. A wash that leaves the Card's own ink
 * under the theme's number is laid in the other absolute, which only adds to it; the label and the line are then held on
 * the Card under both washes, so a press moves neither.
 */
export const controlHere = (theme: InkTheme, { ink, edge, rest = BARE, lit }: QuietControl): Required<QuietControl> | undefined => {
  const fill = cardFill(theme);
  const own = theme.paintedOn?.ink;
  if (!fill || own === undefined) return undefined;
  const { text } = resolveContrast(theme.contrast);
  const laid = (wash: string): string =>
    !isReadable(wash) || worstRatio(own, paintedOver([wash], fill), text) >= text ? wash : alpha(absoluteAway(own, ABSOLUTE_INK), rgbaValues(wash)[3] ?? 1);
  const washes = [laid(rest), laid(lit)] as const;
  const held = (color: string, as: keyof UiContrast): string => inkFor(theme, { ink: color, on: [fill, washes], as });
  return { ink: held(ink, 'text'), edge: held(edge ?? ink, 'nonText'), rest: washes[0], lit: washes[1] };
};
