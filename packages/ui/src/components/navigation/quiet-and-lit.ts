import { glassOf } from '../../tokens/glass';
import { isTranslucent } from '../../tokens/hold-contrast';
import type { InkLayer } from '../../tokens/ink-for';
import type { RendererTheme } from '../../tokens/renderer-theme';
import { maybeOver, type PaintedRole } from '../../tokens/role-paint';
import { layersHere, markHere, statedMark, statedWord } from '../../tokens/words-on-fill';

/** How much of the words' ink an idle line shows on a fill or a tint. */
const IDLE_SHARE = 0.24;

/**
 * The quiet line beside a lit one (the way to a step still ahead, the line under the tabs): `line` on the page, and where it
 * is see-through. An opaque one is a grey of the page's: on the fill or the tint of a `Box` it is lost, or louder than the
 * lit one, so there it is a pane of the words' own ink.
 */
export const idleLine = (theme: RendererTheme, line: string): string =>
  layersHere(theme).length === 0 || isTranslucent(line) ? line : glassOf({ color: statedWord(theme, theme.palette.text.primary), share: IDLE_SHARE });

/**
 * `ink` (a colour, or a role for its own mark) for a line that lies between what is around the part and the `wash` the part may
 * lay on one side of it, held on both. Where no shade is, it is the one that reads at rest: a wash comes and goes.
 */
export const markBeside = (theme: RendererTheme, ink: string | PaintedRole, wash: string): string => markUnder(theme, ink, [maybeOver(wash)]);

/** {@link markBeside} for a glyph under which the part may lay each of `over`. */
export const markUnder = (theme: RendererTheme, ink: string | PaintedRole, over: readonly InkLayer[]): string => {
  const held = (on?: readonly InkLayer[]): string => (typeof ink === 'string' ? statedMark(theme, ink, on) : markHere(theme, ink, on));
  const both = held(over);
  return statedMark(theme, both) === both ? both : held();
};

/** {@link markUnder} for the words there, at the theme's number for text. */
export const wordUnder = (theme: RendererTheme, ink: string, over: readonly InkLayer[]): string => {
  const both = statedWord(theme, ink, over);
  return statedWord(theme, both) === both ? both : statedWord(theme, ink);
};
