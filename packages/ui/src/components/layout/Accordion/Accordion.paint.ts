import type { AccordionVariant } from './Accordion.base';
import { ACCORDION_ACTIONS, ACCORDION_BORDERED, ACCORDION_GLASS, ACCORDION_HOVER_ALPHA, ACCORDION_RULE_ALPHA, accordionPaint, ACTIONS_PAPER, hoveredPanel } from './Accordion.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkLayer } from '../../../tokens/ink-for';
import { hoverOver, paintedBy } from '../../../tokens/page-around';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { roleHalo, roleTyped } from '../../../tokens/role-paint';
import { markHere, markOnPaper, statedMark, statedWord } from '../../../tokens/words-on-fill';
import { markBeside, markUnder, wordUnder } from '../../navigation/quiet-and-lit';

/** The accordion's colours, for both renderers: each is the theme's, held on what lies around the part. */

/** The wash on a header under a pointer. */
const headerWash = (theme: RendererTheme): string => hoverOver(theme, ACCORDION_HOVER_ALPHA, false);

/** What a pointer may lay under a header's words: the panel's wash, the header's own, both or none. */
const headerLayers = (theme: RendererTheme): readonly InkLayer[] => {
  const wash = headerWash(theme);
  const washed = [glassOf({ color: wash, share: 0 }), wash];
  return [washed, washed];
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
    bordered: { line: divider, marked: markHere(theme, primary), ring: roleHalo(primary, ACCORDION_BORDERED.ring.alpha) },
    hovered: (disabled: boolean): string => hoveredPanel(theme, disabled),
  };
};

/** The ink of the words in a panel, its header's and its content's. A panel that is off keeps the theme's own. `theme` is the one around the panel. */
export const panelInk = (theme: RendererTheme, variant: AccordionVariant, disabled: boolean, expanded: boolean): string => {
  const { text, action } = theme.palette;
  if (disabled) return text.primary;
  const inside = paintedBy(theme, accordionPaint(variant, disabled, expanded, action.disabledBackground));
  return wordUnder(inside, inside.palette.text.primary, headerLayers(inside));
};

/** What a header is painted in. `theme` is the one inside the panel. */
export const headerPaint = (theme: RendererTheme) => {
  const { primary, text, action } = theme.palette;
  const layers = headerLayers(theme);
  const marked = (ink: string): string => markOnPaper(theme, ink, ACCORDION_HOVER_ALPHA);
  return {
    /** A header under a pointer: its wash, its words and its icon there. */
    hover: {
      ground: headerWash(theme),
      ink: statedWord(theme, wordUnder(theme, text.primary, layers), layers),
      marked: marked(markHere(theme, primary, layers)),
    },
    /** A header the keyboard is on: its ground, its words and its icons there, and the ring round it, which has the header's ground on one side and what lies around on the other. */
    focus: {
      ground: action.focus,
      ink: statedWord(theme, text.primary, [action.focus]),
      icon: statedMark(theme, text.secondary, [action.focus]),
      marked: statedMark(theme, primary.main, [action.focus]),
      ring: markBeside(theme, primary, action.focus),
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
