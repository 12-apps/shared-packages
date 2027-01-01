import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { glassOf, paneOf } from '../../../tokens/glass';
import { hintPaint } from '../../../tokens/hint-paint';
import { figureInk } from '../HeatMap/heat-map-colors';
import type { InkTheme } from '../../../tokens/ink-for';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { type PaintedRole, roleGradient, roleWord } from '../../../tokens/role-paint';
import { statedMark, statedWord } from '../../../tokens/words-on-fill';

/**
 * WHAT A TIMING DIAGRAM IS DRAWN IN, for both renderers (FUT-8239).
 *
 * The five phases have a colour each, held as a mark on the frame as what lies around shows through it. What is written is
 * held too: the plain words and a phase's own on that frame, and a bar's time on the bar from one end to the other.
 */

/** A theme of either renderer, as far as the diagram reads it. */
export type TimingTheme = InkTheme & RendererTheme & { palette: { primary: PaintedRole } };

/** The frame's paper, from its first corner to the last. */
export const framePanes = ({ palette: { background } }: TimingTheme): string[] =>
  [M.frame.paperAlpha, M.frame.paperEndAlpha].map((share) => glassOf(paneOf(background.paper, share)));

/** The line round the frame, and the hairline between its parts. */
export const frameLines = ({ palette: { divider } }: TimingTheme) => ({
  border: glassOf(paneOf(divider, M.frame.borderAlpha)),
  rule: glassOf(paneOf(divider, M.rule.alpha)),
});

/** A word in `ink` on the frame. */
export const frameWord = (theme: TimingTheme, ink: string): string => statedWord(theme, ink, [framePanes(theme)]);

/** `color`, a phase's own, as its bar and its swatch in the legend are painted. */
export const phaseMark = (theme: TimingTheme, color: string): string => statedMark(theme, color, [framePanes(theme)]);

/**
 * `color` as a bar that carries its time. The time comes first: where the theme declares a number that neither black nor
 * white makes on the mark, and black did on the phase's own colour, the bar is only as dark as the time allows.
 */
export const barMark = (theme: TimingTheme, color: string): string => {
  const mark = phaseMark(theme, color);
  const under = (ink: string, fill: string): string => statedWord(theme, fill, [ink]);
  const { black, white } = ABSOLUTE_INK;
  const isRead = [black, white].some((ink) => under(ink, mark) === mark);
  return isRead || under(black, color) !== color ? mark : under(black, mark);
};

/** The total under the rows, in the brand. */
export const totalWord = (theme: TimingTheme): string => frameWord(theme, roleWord(theme.palette.primary));

/** A phase's `color` from one end of its bar to the other, which keeps `share` of it. */
const barStops = (color: string, share: number): string[] => [color, glassOf(paneOf(color, share))];

/** That bar as a ground. */
export const barPaint = (color: string, angle: number, share: number): string => roleGradient(angle, ...barStops(color, share));

/** The time written on the bar. */
export const barWord = (theme: TimingTheme, color: string, share = 1): string =>
  statedWord(theme, figureInk(theme, color), [framePanes(theme), barStops(color, share)]);

/** The bubble that explains a bar, which stands over the frame. */
export const tipPaint = (theme: TimingTheme): ReturnType<typeof hintPaint> => hintPaint(theme, [framePanes(theme)]);

/** The glow under a bar, in the phase's own colour. */
export const barGlow = (color: string, share: number): string => glassOf(paneOf(color, share));
