import { Platform, type Insets, type TextStyle, type ViewStyle } from 'react-native';

import type { ScheduleGridLayout } from './schedule-grid-layout';
import { SCHEDULE_GRID_METRICS as M, SCHEDULE_NAME_METRICS as NAME } from './ScheduleGrid.metrics';
import { signalInk } from './schedule-tones.base';
import { MUI_TYPE } from '../../../tokens/mui-type';
import type { UiFontWeight, UiTheme } from '../../../tokens/theme';

/** What every part of the grid is drawn from. */
export interface GridLook {
  theme: UiTheme;
  /** A design px of a BOX on this device: the reader's font scale and the theme's density, as the web's `rem`. */
  scale: (px: number) => number;
  layout: ScheduleGridLayout;
}

interface TextLook {
  size: number;
  color: string;
  weight?: UiFontWeight;
  lineHeight?: number;
}

/** A `Text`'s own style: the device applies the reader's font scale to it, so only density is applied here. */
export function textStyle(theme: UiTheme, { size, color, weight = 'normal', lineHeight = MUI_TYPE.body1.lineHeight }: TextLook): TextStyle {
  const fontSize = size * theme.density.factor;
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * lineHeight,
    fontWeight: String(theme.typography.weights[weight]) as TextStyle['fontWeight'],
    color,
  };
}

/** Between the columns of a line. */
export function lineStyle({ scale }: GridLook): ViewStyle {
  return { flexDirection: 'row', alignItems: 'stretch', gap: scale(M.gap) };
}

export const personLineStyle = (look: GridLook): ViewStyle => ({ ...lineStyle(look), marginBottom: look.scale(M.gap) });

export const headerLineStyle = (look: GridLook): ViewStyle => ({ ...lineStyle(look), paddingVertical: look.theme.spacing(0.75) });

/** A day's column: an equal share while the days fit, its own fixed width while they scroll. */
export function dayColumnStyle({ scale, layout }: GridLook): ViewStyle {
  return layout.scrolls ? { width: scale(layout.day) } : { flex: 1, minWidth: 0 };
}

export const nameColumnStyle = ({ scale, layout }: GridLook): ViewStyle => ({ width: scale(layout.name) });

export const totalColumnStyle = ({ scale, layout }: GridLook): ViewStyle => ({ width: scale(layout.total) });

export function headerLabelStyle({ theme }: GridLook, today: boolean, past: boolean): TextStyle {
  const { primary, text } = theme.palette;
  const resting = past ? text.secondary : text.primary;
  return textStyle(theme, { size: M.headerLabel, weight: 'medium', color: today ? primary.main : resting });
}

/** A day's sublabel and adornment, and the corner's words. */
export const headerNoteStyle = ({ theme }: GridLook): TextStyle =>
  textStyle(theme, { size: M.headerSublabel, color: theme.palette.text.secondary });

export const totalTextStyle = ({ theme }: GridLook): TextStyle => ({
  ...textStyle(theme, { size: M.total, color: theme.palette.text.secondary }),
  textAlign: 'right',
});

export function groupTitleStyle({ theme }: GridLook): TextStyle {
  return {
    ...textStyle(theme, { size: M.groupTitle, weight: 'medium', color: theme.palette.text.secondary }),
    letterSpacing: M.groupTitle * theme.density.factor * 0.05,
    textTransform: 'uppercase',
    paddingTop: theme.spacing(1.5),
    paddingBottom: theme.spacing(0.5),
  };
}

/** How a cell is drawn right now. */
export interface CellLook {
  today: boolean;
  blocked: boolean;
  closed: boolean;
  /** A create or copy will land here: dashed, with the hours as ghost text. */
  target: boolean;
  /** A block is being moved over it, or is held in it. */
  over: boolean;
  /** Its "+" can be pressed. */
  open: boolean;
}

/** A mouse's cursor, in a browser: React Native's own type knows two of them. */
const cursorOf = (cursor: string): ViewStyle => (Platform.OS === 'web' ? ({ cursor } as unknown as ViewStyle) : {});

/** What a drag draws on the cell it is over; a blocked or gone day takes none. */
function dragStyle({ theme, scale }: GridLook, state: CellLook): ViewStyle | null {
  if (state.blocked || state.closed || !(state.target || state.over)) return null;
  const lit: ViewStyle = { borderColor: theme.palette.primary.main, backgroundColor: theme.palette.action.selected };
  return state.target ? { ...lit, borderWidth: scale(M.targetBorder), borderStyle: 'dashed' } : lit;
}

export function cellStyle(look: GridLook, state: CellLook): ViewStyle {
  const { theme, scale } = look;
  const { divider, primary, action } = theme.palette;
  const quiet = state.blocked || state.closed;
  return {
    ...dayColumnStyle(look),
    minHeight: scale(M.cellMinHeight),
    borderRadius: scale(M.cellRadius),
    borderWidth: 1,
    borderColor: state.today && !quiet ? primary.main : divider,
    // A blocked cell's fill is its hatch.
    backgroundColor: quiet ? 'transparent' : action.hover,
    padding: scale(M.cellPadding),
    gap: scale(M.blockGap),
    overflow: 'hidden',
    ...(state.open ? cursorOf('cell') : null),
    ...(state.blocked ? cursorOf('not-allowed') : null),
    ...dragStyle(look, state),
  };
}

/** The hours a create or copy will put in a cell, top left. */
export const ghostTextStyle = ({ theme }: GridLook): TextStyle => ({
  ...textStyle(theme, { size: M.blockFont, weight: 'medium', color: theme.palette.primary.main }),
  pointerEvents: 'none',
  paddingHorizontal: theme.spacing(0.75),
  paddingVertical: theme.spacing(0.5),
});

/** Over a block's edge, where a finger takes it to copy: it leaves the middle for a move. */
export const gripReachStyle = (side: 'l' | 'r'): ViewStyle => ({
  position: 'absolute',
  top: 0,
  bottom: 0,
  [side === 'l' ? 'left' : 'right']: 0,
  width: '33%',
  maxWidth: TAP_FLOOR,
  alignItems: side === 'l' ? 'flex-start' : 'flex-end',
});

/** The edge itself, where a mouse takes it. The bar keeps off the hours where the block's padding gave way to them. */
export function gripStyle({ scale, layout }: GridLook, side: 'l' | 'r'): ViewStyle {
  const { width, barWidth } = M.grip;
  const pad = side === 'l' ? layout.blockStart : layout.blockEnd;
  const edge = scale(Math.min((width - barWidth) / 2, Math.max(0, pad - barWidth - 0.5)));
  return {
    flex: 1,
    width: scale(width),
    justifyContent: 'center',
    alignItems: side === 'l' ? 'flex-start' : 'flex-end',
    paddingLeft: side === 'l' ? edge : 0,
    paddingRight: side === 'r' ? edge : 0,
    ...cursorOf('ew-resize'),
  };
}

export const gripBarStyle = ({ scale }: GridLook, ink: string): ViewStyle => ({
  width: scale(M.grip.barWidth),
  height: scale(M.grip.barHeight),
  borderRadius: scale(M.grip.barRadius),
  backgroundColor: ink,
  opacity: 0.5,
});

export const skeletonStyle = ({ theme, scale }: GridLook): ViewStyle => ({
  minHeight: scale(M.cellMinHeight),
  borderRadius: scale(M.cellRadius),
  backgroundColor: theme.palette.action.hover,
});

export const blockedLabelStyle = ({ theme }: GridLook): TextStyle => ({
  ...textStyle(theme, { size: M.blockFont, color: theme.palette.text.secondary, lineHeight: 1.3 }),
  paddingHorizontal: theme.spacing(0.75),
  paddingVertical: theme.spacing(0.5),
});

/** The block's box, its border and its padding; the tone's colours are the caller's. */
export function blockBoxStyle({ scale, layout }: GridLook, movable: boolean): ViewStyle {
  return {
    ...cursorOf(movable ? 'grab' : 'pointer'),
    borderRadius: scale(M.blockRadius),
    borderWidth: 1,
    paddingVertical: scale(M.blockPadding.y),
    paddingLeft: scale(layout.blockStart),
    paddingRight: scale(layout.blockEnd),
  };
}

export const blockTextStyle = ({ theme }: GridLook, color: string, weight: UiFontWeight): TextStyle =>
  textStyle(theme, { size: M.blockFont, color, weight, lineHeight: 1.35 });

/** The selected block's ring, just outside its border: a `View`, for a device with no box shadow. */
export function selectedRingStyle({ theme, scale }: GridLook): ViewStyle {
  const reach = -(scale(M.ring) + 1);
  return {
    position: 'absolute',
    pointerEvents: 'none',
    top: reach,
    right: reach,
    bottom: reach,
    left: reach,
    borderWidth: scale(M.ring),
    borderColor: theme.palette.primary.main,
    borderRadius: scale(M.blockRadius + M.ring),
  };
}

/**
 * How far a block's press area reaches into its cell: the padding round it,
 * half the gap to a neighbour, and under the last one the rest of the smallest
 * cell. The cell clips what is past it.
 */
export function blockReach({ scale }: GridLook, first: boolean, last: boolean): Required<Insets> {
  const edge = scale(M.cellPadding);
  const between = scale(M.blockGap) / 2;
  return { top: first ? edge : between, bottom: last ? scale(M.cellMinHeight / 2) : between, left: edge, right: edge };
}

/** A keyboard's focus ring, as the web's; none otherwise, so no browser draws a second. */
export function focusRingStyle({ theme, scale }: Pick<GridLook, 'theme' | 'scale'>, focused: boolean, offset: number): ViewStyle {
  // `solid` too: a browser draws its own `auto` outline whatever its width.
  if (!focused) return { outlineWidth: 0, outlineStyle: 'solid' };
  return {
    outlineWidth: scale(M.ring),
    outlineStyle: 'solid',
    outlineColor: theme.palette.primary.main,
    outlineOffset: scale(offset),
  };
}

export const nameTextStyle = (theme: UiTheme, size: number): TextStyle =>
  textStyle(theme, { size, weight: 'medium', color: theme.palette.text.primary });

export const metaTextStyle = (theme: UiTheme, size: number, tone: 'default' | 'warning'): TextStyle => ({
  ...textStyle(theme, {
    size,
    color: tone === 'warning' ? signalInk(theme, 'warning', theme.palette.background.default) : theme.palette.text.secondary,
  }),
  marginTop: theme.spacing(0.25),
});

/** The name as a button: its words' width, and a finger's height round it. */
export const nameButtonStyle = (scale: GridLook['scale']): ViewStyle => ({
  alignSelf: 'flex-start',
  maxWidth: '100%',
  minHeight: scale(NAME.button.minHeight),
  justifyContent: 'center',
  borderRadius: scale(NAME.button.radius),
});

/** The least a finger is given to press, in px (the platforms' floor; it does not scale). */
const TAP_FLOOR = 44;

export const nameButtonReach = (scale: GridLook['scale']): number => Math.max(0, (TAP_FLOOR - scale(NAME.button.minHeight)) / 2);

