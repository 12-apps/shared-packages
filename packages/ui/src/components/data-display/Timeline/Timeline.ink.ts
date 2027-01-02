import { TIMELINE_METRICS as M } from './Timeline.metrics';
import { celebrationPaint } from '../../../tokens/celebration';
import { isReadable } from '../../../tokens/color';
import { glassOf, paneOf } from '../../../tokens/glass';
import type { InkLayer, InkTheme } from '../../../tokens/ink-for';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { maybeOver, type PaintedRole, roleMark, roleTyped } from '../../../tokens/role-paint';
import { statedMark, statedWord } from '../../../tokens/words-on-fill';

/**
 * WHAT A TIMELINE IS DRAWN IN, for both renderers (FUT-8239).
 *
 * Its card is the page's paper, a little of what lies around showing through: the words and marks on it are held on both.
 * They are asked for outside the card, where the theme still says what that is.
 */

/** A theme of either renderer, as far as the timeline reads it. */
export type TimelineTheme = InkTheme & RendererTheme & { palette: { primary: PaintedRole } };

/** The brand as a mark on what lies around the timeline: the line, a dot, the bar it is scrolled by. */
const brandMark = (theme: TimelineTheme): string => statedMark(theme, roleMark(theme, theme.palette.primary));

/** An entry's card and everything written on it. */
export const cardInk = (theme: TimelineTheme) => {
  const { background, divider, text, action, primary } = theme.palette;
  const panes = [M.card.paperAlpha, M.card.paperEndAlpha].map((share) => glassOf(paneOf(background.paper, share)));
  /** See-through under any brand: a solved one's own wash is opaque, and made for the page. */
  const chipGround = roleTyped(primary, M.chip.fillAlpha);
  const word = (ink: string, ...over: readonly InkLayer[]): string => statedWord(theme, ink, [panes, ...over]);
  return {
    panes,
    border: glassOf(paneOf(divider, M.card.borderAlpha)),
    title: word(text.primary),
    /** The timestamp and the description. */
    quiet: word(text.secondary),
    /** The glyph that opens the details, at rest and under a pointer. */
    toggle: statedMark(theme, action.active, [panes, maybeOver(action.hover)]),
    ring: statedMark(theme, roleMark(theme, primary), [panes]),
    chip: { ground: chipGround, border: roleTyped(primary, M.chip.borderAlpha), word: word(text.primary, chipGround) },
  };
};

export type CardInk = ReturnType<typeof cardInk>;

/** The line from one dot to the next, and what is left of it at its far end. */
export const railStops = (theme: TimelineTheme): string[] => {
  const mark = brandMark(theme);
  return [mark, glassOf(paneOf(mark, M.connector.endAlpha))];
};

/** The dot of an entry: in the `color` its data brings, else in the brand. `flat` is a renderer that paints no gradient, and shows the first of its stops alone. */
export const dotInk = (theme: TimelineTheme, color?: string, flat = false) => {
  const { background, primary, text } = theme.palette;
  const mark = brandMark(theme);
  const markOver = (ink: string, fills: readonly string[]): string => statedMark(theme, ink, [fills]);
  /** The brand's own end, held under the glyph the brand itself carries; as typed beside a brand no ratio can be read from. */
  const brandEnd = isReadable(mark) ? markOver(primary.light, [markOver(background.paper, [mark])]) : primary.light;
  const end = mark === primary.main ? brandEnd : mark;
  const stops = color ? [color, glassOf(paneOf(color, M.dot.endAlpha))] : [mark, end];
  const [fill = mark] = stops;
  const seen = flat ? [fill] : stops;
  return {
    stops,
    fill,
    border: background.paper,
    glow: glassOf(paneOf(fill, M.dot.shadow.alpha)),
    glyph: markOver(background.paper, color ? seen : [mark]),
    /** An icon the host wrote as text. */
    word: statedWord(theme, text.primary, [seen]),
  };
};

/** The button that acts on an entry: the product's own sweep, whose ends are `stops`, and its label. */
export const actionInk = (theme: TimelineTheme, stops: readonly string[]) => {
  const { ink, fills } = celebrationPaint(theme, stops);
  return { fills, label: ink };
};

/** The bar an overflowing timeline is scrolled by, on the web. */
export const scrollbarInk = (theme: TimelineTheme) => {
  const thumb = (share: number): string => glassOf(paneOf(brandMark(theme), share));
  return { track: glassOf(paneOf(theme.palette.action.disabled, M.scrollbar.track)), thumb: thumb(M.scrollbar.thumb), thumbHeld: thumb(M.scrollbar.thumbHeld) };
};
