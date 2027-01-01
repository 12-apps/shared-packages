import type { TextStyle, ViewStyle } from 'react-native';

import { DIALOG_BODY_PADDING_UNITS, DIALOG_CONTENT_PADDING_UNITS } from '../Dialog/Dialog.metrics';
import { SEQUENCE_METRICS as M } from './SequenceResolver.metrics';
import { flatTint } from '../../../tokens/flat-tint';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { roleBannerWash, roleWashWord } from '../../../tokens/role-paint';
import { withStepInk } from '../../../tokens/role-step';
import type { UiTheme } from '../../../tokens/theme';
import { statedWord } from '../../../tokens/words-on-fill';

/*
 * The native resolver's paint, step for step with `SequenceResolver.styles.ts`
 * and `SequenceResolver.header.styles.ts`. Spacing is in MUI units through
 * `theme.spacing`; every other number is `SEQUENCE_METRICS`.
 */

/** The gap between the chrome, the body and each part of a screen (MUI 2.25). */
export const COLUMN_GAP_UNITS = 2.25;
/** Between the footer's actions (MUI 1.25). */
const ACTION_GAP_UNITS = 1.25;

const medium = (theme: UiTheme): TextStyle['fontWeight'] => `${theme.typography.weights.medium}` as TextStyle['fontWeight'];

/** The chrome (handle, header, bar): the Dialog body's own padding on top and at the sides. */
export function chromeStyle(theme: UiTheme): ViewStyle {
  return {
    gap: theme.spacing(COLUMN_GAP_UNITS),
    paddingTop: theme.spacing(DIALOG_BODY_PADDING_UNITS.top),
    paddingHorizontal: theme.spacing(DIALOG_BODY_PADDING_UNITS.horizontal),
    paddingBottom: theme.spacing(COLUMN_GAP_UNITS),
    flexShrink: 0,
  };
}

/** The `dense` `DialogContent`'s own padding on every side, which the body's box below sits inside. */
const DENSE = DIALOG_CONTENT_PADDING_UNITS.dense;

/**
 * The body's box inside a `dense` `DialogContent`: the screen's parts, a gap
 * between each, flush under the chrome (the chrome's gap is the space), the
 * Dialog body's sides and bottom. It takes back the dense padding on top and
 * tops up the rest, so the Dialog needs no native-only prop for it.
 */
export function bodyContentStyle(theme: UiTheme): ViewStyle {
  return {
    gap: theme.spacing(COLUMN_GAP_UNITS),
    marginTop: -theme.spacing(DENSE),
    paddingHorizontal: theme.spacing(DIALOG_BODY_PADDING_UNITS.horizontal - DENSE),
    paddingBottom: theme.spacing(DIALOG_BODY_PADDING_UNITS.bottom - DENSE),
  };
}

/** The paper on a phone: never taller than 95% of the window (the web's `95dvh`). */
export function paperStyle(touch: boolean, windowHeight: number): ViewStyle | undefined {
  return touch ? { maxHeight: (windowHeight * M.sheetMaxHeightPercent) / 100 } : undefined;
}

export function handleStyle(theme: UiTheme): ViewStyle {
  return {
    alignSelf: 'center',
    width: M.handle.width,
    height: M.handle.height,
    borderRadius: M.handle.height / 2,
    backgroundColor: theme.palette.divider,
  };
}

export function stepLabelStyle(theme: UiTheme): TextStyle {
  return { fontSize: M.stepLabel, lineHeight: M.stepLabel * 1.43, fontWeight: medium(theme), color: theme.palette.text.secondary };
}

/**
 * The intro's and the end screen's title, and the overview's, over the
 * library `Heading`'s step: the web's size and weight. Focus is moved onto it
 * for a screen reader, not by a key press, so it draws no ring: the web's
 * `outline: none`. Chromium's ring is `outline-style: auto`, which ignores a
 * width of 0, so the style is set as well.
 */
export function titleStyle(theme: UiTheme, size: number, lineHeight: number): TextStyle {
  return {
    fontSize: size,
    lineHeight: size * lineHeight,
    letterSpacing: 0,
    fontWeight: medium(theme),
    color: theme.palette.text.primary,
    outlineStyle: 'solid',
    outlineWidth: 0,
  };
}

export function secondaryTextStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary };
}

export function categoryLabelStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), fontWeight: medium(theme), color: theme.palette.text.primary };
}

export function categoryDescriptionStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2', M.categoryDescription), color: theme.palette.text.secondary };
}

export function introListStyle(theme: UiTheme): ViewStyle {
  return { borderWidth: 1, borderColor: theme.palette.divider, borderRadius: M.listRadius, overflow: 'hidden' };
}

export function categoryRowStyle(theme: UiTheme, last: boolean, pressed: boolean): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    minHeight: M.categoryMinHeight,
    paddingHorizontal: theme.spacing(1.75),
    paddingVertical: theme.spacing(1.25),
    borderBottomWidth: last ? 0 : 1,
    borderColor: theme.palette.divider,
    backgroundColor: pressed ? theme.palette.action.hover : undefined,
  };
}

/** The count on a kind: the danger signal's deep step on its soft ground, the light step by night. */
export function countBadgeStyle(theme: UiTheme): { box: ViewStyle; text: TextStyle } {
  const { danger, background } = theme.palette;
  const ground = roleBannerWash(danger, 1, flatTint(background.paper, danger.main));
  return {
    box: {
      minWidth: M.countBadge,
      height: M.countBadge,
      paddingHorizontal: theme.spacing(0.75),
      borderRadius: M.countBadge / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ground,
    },
    text: {
      ...muiTypeStyle(theme, 'body1'),
      fontWeight: medium(theme),
      color: statedWord(theme, roleWashWord(withStepInk(theme, danger)), [ground]),
    },
  };
}

/** A kind's words: the row's width, a line under the label for its description. */
export const categoryTextStyle: ViewStyle = { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 2 };

/** The header row: Back and the label at the start, close at the end. */
export function headerRowStyle(theme: UiTheme): ViewStyle {
  return { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing(1.5) };
}

/** Back and the label; on a narrow sheet the label wraps to its own row rather than squeeze. */
export function headerStartStyle(theme: UiTheme): ViewStyle {
  return { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing(0.75), flexShrink: 1, minWidth: 0 };
}

/** The footer, as the web draws each kind (see `footerSx`). */
export function footerStyle(theme: UiTheme, touch: boolean, layout: 'end' | 'split'): ViewStyle {
  const gap = theme.spacing(ACTION_GAP_UNITS);
  if (touch) return { flexDirection: 'row', flexWrap: 'wrap', gap };
  if (layout === 'split') return { flexDirection: 'row', gap };
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap,
    paddingTop: theme.spacing(1.5),
    borderTopWidth: 1,
    borderColor: theme.palette.divider,
  };
}

/**
 * One footer action: on a phone it shares the row while its label fits and
 * takes a full row otherwise; on a pointer `'split'` it is one of two equal columns.
 */
export function actionStyle(touch: boolean, split: boolean): ViewStyle | undefined {
  if (touch) return { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', maxWidth: '100%' };
  return split ? { flexGrow: 1, flexBasis: 0 } : undefined;
}

export function doneStyle(theme: UiTheme): ViewStyle {
  return { alignItems: 'center', gap: theme.spacing(1.25), paddingVertical: theme.spacing(1.5) };
}

/** A kind in the overview: its words take the row, its pick drops under them below `overviewTextMin`. */
export function overviewRowStyle(theme: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing(1.5),
    rowGap: theme.spacing(1),
    paddingVertical: theme.spacing(1.5),
    borderBottomWidth: 1,
    borderColor: theme.palette.divider,
  };
}

export const overviewTextStyle: ViewStyle = { ...categoryTextStyle, flexBasis: M.overviewTextMin };

export function overviewFooterStyle(theme: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingTop: theme.spacing(2),
    marginTop: theme.spacing(2),
    borderTopWidth: 1,
    borderColor: theme.palette.divider,
  };
}
