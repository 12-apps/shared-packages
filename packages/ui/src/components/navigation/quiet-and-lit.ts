import { glassOf } from '../../tokens/glass';
import { isTranslucent } from '../../tokens/hold-contrast';
import type { InkLayer } from '../../tokens/ink-for';
import { fillAround, type SurfaceKeys } from '../../tokens/page-around';
import type { RendererTheme } from '../../tokens/renderer-theme';
import { maybeOver, type PaintedRole, rolePressedWash, roleWash, type WashStep } from '../../tokens/role-paint';
import { layersHere, markHere, statedMark, statedWord } from '../../tokens/words-on-fill';

/** How much of the words' ink an idle line shows on a fill or a tint. */
const IDLE_SHARE = 0.24;

/** How much of the done line's colour the line to a step still ahead shows there: the least that reads near 3:1, and less than the done one. */
const AHEAD_SHARE = 0.72;

/** The theme's own washes, and how much of the words' ink stands for each on a `Box`. */
const PLAIN_SHARE = { hover: 0.06, selected: 0.12, focus: 0.12 } as const;

/** `layer` on the page, and where it is see-through. An opaque one is made for the page: on a `Box` it is lost in a tint and a second fill on a fill, so there it is `share` of `ink`. */
const paneHere = (theme: RendererTheme, layer: string, ink: () => string, share: number): string =>
  layersHere(theme).length === 0 || isTranslucent(layer) ? layer : glassOf({ color: ink(), share });

/** The words' ink, as it reads on what lies around. */
const wordsInk = (theme: RendererTheme) => (): string => statedWord(theme, theme.palette.text.primary);

/** The theme's plain wash for a part `state` is on, seen on a `Box` too. */
export const plainWash = (theme: RendererTheme, state: keyof typeof PLAIN_SHARE): string => paneHere(theme, theme.palette.action[state], wordsInk(theme), PLAIN_SHARE[state]);

/** The wash of `role`, seen on a `Box` too: `strength` of it, or the step under a press. */
export const washHere = (theme: RendererTheme, role: PaintedRole, strength: number | WashStep): string => {
  const [wash, share] = typeof strength === 'number' ? [roleWash(role, strength), strength] : [rolePressedWash(role, strength), strength.pressed];
  return paneHere(theme, wash, () => markHere(theme, role), share);
};

/**
 * The line to a step still ahead: `line` on the page. On a `Box` that grey of the page's is louder than the line of a step that
 * is done, or lost, so there it is a pane of that line's own colour, `role`'s mark, and always the quieter of the two.
 */
export const aheadLine = (theme: RendererTheme, line: string, role: PaintedRole): string => paneHere(theme, line, () => markHere(theme, role), AHEAD_SHARE);

/**
 * The quiet line beside a lit one (the line under the tabs): `line` on the page, and where it
 * is see-through. An opaque one is a grey of the page's: on the fill or the tint of a `Box` it is lost, or louder than the
 * lit one, so there it is a pane of the words' own ink.
 */
export const idleLine = (theme: RendererTheme, line: string): string =>
  paneHere(theme, line, wordsInk(theme), IDLE_SHARE);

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

/**
 * A glyph's ink on the web, `held` from the theme's `own`. Inside a filled `Box`, where the theme's own does not read and another was
 * held on the fill, the glyph takes its word's: where a screen paints the part a ground and an ink of its own, a colour held on the fill is lost there.
 */
export const withWord = (theme: SurfaceKeys, own: string, held: string): string => (fillAround(theme) && held !== own ? 'currentColor' : held);
