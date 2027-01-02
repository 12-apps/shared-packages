/** The `SectionNav`'s brand marks and words, for a theme no ratio is read from (FUT-8241). */
import type { UiTheme } from '../../../../tokens/theme';
import { litPill, navMuted, navRing, pressedSlot, quietPill, railRow, raisedCaption, raisedPaint } from '../SectionNav.paint';

type Of = Record<string, (theme: UiTheme) => string>;

export const SECTION_NAV_MARKS: Of = {
  'the ring of a slot': (theme) => navRing(theme),
  'the icon in the lit pill': (theme) => litPill(theme).ink,
  'the icon of a row': (theme) => railRow(theme, false).icon,
  'the raised button': (theme) => raisedPaint(theme).fill,
  'the ring round the raised button': (theme) => raisedPaint(theme).ring,
};
export const SECTION_NAV_INKS: Of = {
  'a slot at rest': navMuted,
  'a row': (theme) => railRow(theme, false).word,
  "a row's description": (theme) => railRow(theme, false).muted,
  'the quiet count': (theme) => quietPill(theme).ink,
  'a slot under a finger': (theme) => pressedSlot(theme, { icon: theme.palette.text.secondary, label: theme.palette.text.primary }, false).label,
  'the word under the raised button': (theme) => raisedCaption(theme, { inert: false, dimmed: false }),
};
