import type { AccordionVariant } from './Accordion.base';
import { ACCORDION_ACTIONS, ACCORDION_BORDERED, ACCORDION_GLASS, ACCORDION_HOVER_ALPHA, ACCORDION_RULE_ALPHA, accordionPaint, ACTIONS_PAPER, hoveredPanel } from './Accordion.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkLayer } from '../../../tokens/ink-for';
import { hoverOver, paintedBy } from '../../../tokens/page-around';
import { FAINTEST, fillOf, inkOnPaint, type Paints, washOnPaint } from '../../../tokens/painted-ground';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { roleHalo, roleTyped } from '../../../tokens/role-paint';
import { markBetween } from '../../../tokens/seam-and-slab';
import { markHere, markOnPaper, statedMark, statedWord } from '../../../tokens/words-on-fill';
import { markBeside, markUnder, plainWash, wordUnder } from '../../navigation/quiet-and-lit';

/** The accordion's colours, for both renderers: each is the theme's, held on what lies around the part. */

/** The words of a header on the `paints` it lays on a fill. */
const wordOver = (theme: RendererTheme, paints: Paints): string => inkOnPaint(theme, { ink: theme.palette.text.primary, paints, as: 'text' });

/** The wash on a header under a pointer. On a fill where the theme's own takes the words under their number, it is the one they read best on. */
const headerWash = (theme: RendererTheme): string =>
  washOnPaint(theme, {
    own: hoverOver(theme, ACCORDION_HOVER_ALPHA, false),
    share: ACCORDION_HOVER_ALPHA,
    paints: (wash) => [wash],
    ink: (paints) => wordOver(theme, paints),
  });

/** What a pointer may lay under a header's words: the panel's wash, the header's own, both or none. Over a fill only a header has one: a panel under a pointer is paper there. */
const headerLayers = (theme: RendererTheme): readonly InkLayer[] => {
  const wash = headerWash(theme);
  const washed = [glassOf({ color: wash, share: 0 }), wash];
  return fillOf(theme) ? [washed] : [washed, washed];
};

/** What a panel is painted in, and the lines round it. `theme` is the one around the panel. */
export const panelPaint = (theme: RendererTheme) => {
  const { background, primary, divider } = theme.palette;
  const glass = (state: 'rest' | 'hover' | 'expanded') => ({
    ground: glassOf({ color: background.paper, share: ACCORDION_GLASS.background[state] }),
    line: roleTyped(primary, ACCORDION_GLASS.border[state]),
  });
  return {
    glass: { rest: glass('rest'), hover: glass('hover'), expanded: glass('expanded'), shadow: roleHalo(primary, ACCORDION_GLASS.shadow.alpha) },
    bordered: { line: divider, marked: markBetween(theme, primary, background.paper), ring: roleHalo(primary, ACCORDION_BORDERED.ring.alpha) },
    hovered: (disabled: boolean): string => hoveredPanel(theme, disabled),
  };
};

/** The ink of the words in a panel, its header's and its content's. A panel that is off keeps the theme's own. `theme` is the one around the panel. */
export const panelInk = (theme: RendererTheme, variant: AccordionVariant, disabled: boolean, expanded: boolean): string => {
  const { text, action } = theme.palette;
  if (disabled) return text.primary;
  const inside = paintedBy(theme, accordionPaint(variant, disabled, expanded, action.disabledBackground));
  const word = wordUnder(inside, inside.palette.text.primary, headerLayers(inside));
  if (!fillOf(inside)) return word;
  // On a fill the glass is see-through: the word is held on it again as a screen cuts its colours, a level under the mix.
  const { rest, expanded: open } = panelPaint(theme).glass;
  // A closed panel turns open under its word, and the glass under a pointer lies between the two.
  const glass = (expanded ? [open] : [rest, open]).map(({ ground }) => ground);
  return inkOnPaint(theme, { ink: word, paints: [glass, ...headerLayers(inside)], as: 'text' });
};

/** `ink` on a `ground` a header lays on a fill. The glass under it is cut to whole levels too: the faintest layer there is, under the ground, takes that level off. */
const onCut = (theme: RendererTheme, ink: string, ground: string): string =>
  inkOnPaint(theme, { ink, paints: [glassOf({ color: ground, share: FAINTEST }), ground], as: 'text' });

/** What a header is painted in. `theme` is the one inside the panel. */
export const headerPaint = (theme: RendererTheme) => {
  const { primary, text } = theme.palette;
  const focused = plainWash(theme, 'focus');
  const layers = headerLayers(theme);
  const wash = headerWash(theme);
  const marked = (ink: string): string => markOnPaper(theme, ink, ACCORDION_HOVER_ALPHA);
  return {
    /** A header under a pointer: its wash, its words and its icon there. */
    hover: {
      ground: wash,
      ink: fillOf(theme) ? onCut(theme, wordOver(theme, [wash]), wash) : statedWord(theme, wordUnder(theme, text.primary, layers), layers),
      marked: marked(markHere(theme, primary, layers)),
    },
    /** A header the keyboard is on: its ground, its words and its icons there, and the ring round it, which has the header's ground on one side and what lies around on the other. */
    focus: {
      ground: focused,
      ink: onCut(theme, statedWord(theme, text.primary, [focused]), focused),
      icon: statedMark(theme, text.secondary, [focused]),
      marked: markHere(theme, primary, [focused]),
      ring: markBeside(theme, primary, focused),
    },
    icon: markUnder(theme, text.secondary, layers),
    /** The icon while the panel is open and nothing points at its header. */
    marked: marked(markUnder(theme, primary, layers)),
  };
};

/** The line over the details and over the actions. */
export const ruleInk = ({ palette }: RendererTheme): string => glassOf({ color: palette.divider, share: ACCORDION_RULE_ALPHA });

/** The strip of actions: its see-through paper, and the ink of its words where it lies on a fill. Anywhere else they inherit the panel's. */
export const actionsPaint = (theme: RendererTheme): { ground: string; ink: string | undefined } => {
  const inside = paintedBy(theme, { veil: true, paper: ACTIONS_PAPER });
  return {
    ground: glassOf({ color: theme.palette.background.paper, share: ACCORDION_ACTIONS.backgroundAlpha }),
    ink: inside === theme ? undefined : statedWord(inside, inside.palette.text.primary),
  };
};
