import type { FleetFreshness } from './FleetMap.base';
import { washUnderWord, wordUnderWashes } from '../pressable-ink';
import { glassOf, paneOf } from '../../../tokens/glass';
import { isTranslucent } from '../../../tokens/hold-contrast';
import type { InkTheme } from '../../../tokens/ink-for';
import { maybeOver, type PaintedRole, roleMark } from '../../../tokens/role-paint';
import { statedMark } from '../../../tokens/words-on-fill';

/** A theme of either renderer, as far as the roster reads it. */
export interface FleetTheme extends InkTheme {
  palette: InkTheme['palette'] & {
    primary: PaintedRole;
    success: PaintedRole;
    warning: PaintedRole;
    text: { primary: string; secondary: string; disabled: string };
    action: { hover: string; selected: string };
  };
}

/** How much of white or black a wash is where the theme's own would dim the words of a row. */
const WASH_SHARE = { hover: 0.04, selected: 0.08 } as const;

/**
 * The theme's wash of a selected row. A solved palette states it opaque, mixed over the card, which inside a `Box` tinted
 * with the brand is the very colour around: there it is a share of the words' own ink instead.
 */
const selectedWash = ({ washes, palette: { action, text } }: FleetTheme): string =>
  washes?.length && !isTranslucent(action.selected) ? glassOf(paneOf(text.primary, WASH_SHARE.selected)) : action.selected;

/** What the roster is drawn in, for both renderers: it paints no ground, so all of it is held on what lies around (FUT-8239). */
export const rosterInk = (theme: FleetTheme) => {
  const { primary, success, warning, text, action } = theme.palette;
  const chosen = selectedWash(theme);
  const washes = [action.hover, chosen];
  const name = wordUnderWashes(theme, text.primary, ...washes);
  /** The fainter word of a row, which the washes give way to first. */
  const quiet = wordUnderWashes(theme, text.secondary, ...washes);
  const hover = washUnderWord(theme, quiet, action.hover, WASH_SHARE.hover);
  const selected = washUnderWord(theme, quiet, chosen, WASH_SHARE.selected);
  const mark = (ink: string): string => statedMark(theme, ink, [[...maybeOver(hover), selected]]);
  const dots: Record<FleetFreshness, string> = { live: roleMark(theme, success), lagging: roleMark(theme, warning), stale: text.disabled };
  return {
    name,
    quiet,
    hover,
    selected,
    ring: statedMark(theme, roleMark(theme, primary)),
    /** The dot repeats the word beside it: live, lagging, stale. */
    dot: (freshness: FleetFreshness): string => mark(dots[freshness]),
  };
};
