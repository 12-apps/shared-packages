import type { TextStyle, ViewStyle } from 'react-native';

import { FILL_FIELDS_WIDTH, FILL_ROW_MIN, QUICK, framedMonthsWidth, type FieldsPlacement } from './DateRangePicker.metrics';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import { CARD_RADIUS_UNITS } from '../../layout/Card/Card.metrics';
import { TOUCH_TARGET, WEEK_COLUMNS } from '../Calendar/Calendar.metrics';

/** WHAT THE NATIVE PICKER PAINTS: its two layouts, their rules and the quick entries. */

/** The calendar without the box it draws for itself: the picker, or its frame, is that box. */
export const FLAT_CALENDAR: ViewStyle = { padding: 0, boxShadow: 'none', backgroundColor: 'transparent' };

const HAIRLINE = 1;
const MONTH_WIDTH = WEEK_COLUMNS * TOUCH_TARGET;

/** The quick column beside the months: its own width, its rule, and the gap and padding around it. */
export const quickColumnWidth = (theme: UiTheme): number => QUICK.column.max + HAIRLINE + 2 * theme.spacing(2);

/** The default layout's root: one block of paper, as wide as what it holds. */
export const popoverRoot = (theme: UiTheme): ViewStyle => ({
  alignSelf: 'flex-start',
  maxWidth: '100%',
  gap: theme.spacing(2),
  padding: theme.spacing(2),
  borderRadius: theme.radius.md,
  backgroundColor: theme.palette.background.paper,
  boxShadow: ELEVATION_SHADOWS[1],
});

/** The in-page layout's root: the whole row, its two halves side by side or stacked. */
export const inPageRoot = (theme: UiTheme, sideBySide: boolean): ViewStyle => ({
  flexDirection: sideBySide ? 'row' : 'column',
  alignItems: sideBySide ? 'flex-start' : 'stretch',
  gap: theme.spacing(sideBySide ? 4 : 2),
  width: '100%',
  minWidth: 0,
});

export interface FrameShape {
  placement: FieldsPlacement;
  fill: boolean;
  months: number;
  /** The row the picker has, or `null` before it is known. */
  row: number | null;
  /** The quick column's width when it stands beside the months, else 0. */
  quick: number;
}

/** How the months' frame sits in the in-page layout: the web's four cases (`frameSx`). */
function frameBox(theme: UiTheme, { placement, fill, months, row, quick }: FrameShape): ViewStyle {
  if (placement === 'beside') {
    if (!fill) return { flexGrow: 0, flexShrink: 0 };
    return { flexGrow: 1, flexShrink: 1, minWidth: framedMonthsWidth(months) + quick };
  }
  if (!fill) return { alignSelf: 'center' };
  // The side padding goes before a day column drops under its least width.
  const side = row === null ? theme.spacing(2) : Math.min(theme.spacing(2), Math.max(0, (row - FILL_ROW_MIN) / 2));
  return { alignSelf: 'stretch', paddingHorizontal: side };
}

/** The months' own frame: a card on the page. */
export const monthsFrame = (theme: UiTheme, shape: FrameShape): ViewStyle => ({
  maxWidth: '100%',
  padding: theme.spacing(2),
  borderWidth: HAIRLINE,
  borderColor: theme.palette.divider,
  borderRadius: theme.spacing(CARD_RADIUS_UNITS.md),
  backgroundColor: theme.palette.background.paper,
  ...frameBox(theme, shape),
});

/** The fields' column beside the frame, or the row under it. */
export const fieldsColumn = (sideBySide: boolean, fill: boolean): ViewStyle => {
  if (!sideBySide) return { minWidth: 0 };
  if (fill) return { flexGrow: 0, flexShrink: 1, flexBasis: FILL_FIELDS_WIDTH, minWidth: 0 };
  return { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 };
};

/** The rule above the typed pair, which is a third way in and not a caption. */
export const fieldsDivider = (theme: UiTheme): ViewStyle => ({
  borderTopWidth: HAIRLINE,
  borderColor: theme.palette.divider,
  paddingTop: theme.spacing(2),
});

/**
 * The calendar and the quick ranges. Narrow, the quick ranges stand ABOVE the
 * months and are still read after them (`column-reverse`), as on the web.
 */
export const pickerBody = (theme: UiTheme, narrow: boolean): ViewStyle => ({
  flexDirection: narrow ? 'column-reverse' : 'row',
  alignItems: narrow ? 'stretch' : 'flex-start',
  gap: theme.spacing(2),
  maxWidth: '100%',
});

/**
 * The months' room: their own width where there is that much, less where there
 * is not. Stated, because a month asks for the narrower basis it wraps under
 * and Yoga would give a box that hugs its content exactly that.
 */
export const monthsRoom = (theme: UiTheme, shape: { narrow: boolean; fill: boolean; months: number }): ViewStyle => {
  if (shape.narrow && shape.fill) return { minWidth: 0 };
  return {
    width: shape.months * MONTH_WIDTH + (shape.months - 1) * theme.spacing(3),
    maxWidth: '100%',
    minWidth: 0,
    flexGrow: shape.fill ? 1 : 0,
    flexShrink: 1,
  };
};

/** The rule between the months and the quick ranges, which turns with the layout. */
export const quickDivider = (theme: UiTheme, narrow: boolean): ViewStyle => ({
  borderColor: theme.palette.divider,
  alignSelf: 'stretch',
  flexShrink: 0,
  ...(narrow
    ? { borderBottomWidth: HAIRLINE, paddingBottom: theme.spacing(2) }
    : { borderLeftWidth: HAIRLINE, paddingLeft: theme.spacing(2) }),
});

/** The entries' own box: a column, or the row that scrolls, with room for a focus ring. */
export const quickEntries = (theme: UiTheme, narrow: boolean): ViewStyle => ({
  flexDirection: narrow ? 'row' : 'column',
  gap: theme.spacing(QUICK.gap),
  ...(narrow
    ? { padding: theme.spacing(QUICK.rowInset) }
    : { minWidth: QUICK.column.min, maxWidth: QUICK.column.max }),
});

export interface EntryState {
  narrow: boolean;
  active: boolean;
  overMax: boolean;
  pressed: boolean;
  focused: boolean;
}

function entryEdge(theme: UiTheme, { active, narrow }: EntryState): string {
  if (active) return theme.palette.primary.main;
  return narrow ? theme.palette.divider : 'transparent';
}

function entryWash(theme: UiTheme, { active, overMax, pressed }: EntryState): string {
  if (pressed && !overMax) return theme.palette.action.hover;
  return active ? theme.palette.action.selected : 'transparent';
}

/** One entry: a pill in the row, a line in the column, a touch target in both. */
export const quickEntry = (theme: UiTheme, state: EntryState): ViewStyle => ({
  minHeight: TOUCH_TARGET,
  justifyContent: 'center',
  paddingHorizontal: theme.spacing(QUICK.padding.x),
  paddingVertical: theme.spacing(QUICK.padding.y),
  borderWidth: HAIRLINE,
  borderColor: entryEdge(theme, state),
  borderRadius: state.narrow ? theme.radius.full : theme.radius.md,
  backgroundColor: entryWash(theme, state),
  ...(state.focused
    ? {
        outlineStyle: 'solid',
        outlineWidth: QUICK.ring.width,
        outlineOffset: QUICK.ring.offset,
        outlineColor: theme.palette.primary.main,
      }
    : null),
});

function entryInk(theme: UiTheme, { active, overMax }: EntryState): string {
  if (overMax) return theme.palette.text.disabled;
  return active ? theme.palette.primary.main : theme.palette.text.primary;
}

export const quickLabel = (theme: UiTheme, state: EntryState): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: QUICK.text.size,
  lineHeight: QUICK.text.size * QUICK.text.lineHeight,
  fontWeight: state.active ? '600' : '400',
  color: entryInk(theme, state),
});

export const quickReason = (theme: UiTheme): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: QUICK.reason.size,
  lineHeight: QUICK.reason.size * QUICK.reason.lineHeight,
  marginTop: theme.spacing(QUICK.reason.gap),
  color: theme.palette.text.disabled,
});
