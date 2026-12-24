import { Platform, type TextStyle, type ViewStyle } from 'react-native';

import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import { coverageStrength, type DrawnBar } from './day-ruler-view';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import type { UiTheme } from '../../../tokens/theme';
import { textStyle } from '../ScheduleGrid/ScheduleGrid.styles.native';
import { signalInk } from '../ScheduleGrid/schedule-tones.base';

/** What every part of the ruler is drawn from. */
export interface RulerLook {
  theme: UiTheme;
  /** A design px of a BOX on this device: the reader's font scale and the theme's density, as the web's `rem`. */
  scale: (px: number) => number;
  /** Under 800: each row stacks, and the lines go full width. */
  compact: boolean;
  /** Under 600: no counts, no hours. */
  phone: boolean;
  /** A track's width, in px of this device. */
  trackWidth: number;
}

/** The least a finger is given to press, in px (the platforms' floor; it does not scale). */
const TAP_FLOOR = 44;
/** A block's border. */
export const BORDER = 1;

const FULL_HEIGHT = { position: 'absolute', top: 0, bottom: 0 } as const satisfies ViewStyle;
/** Over the whole of its parent. */
export const FILL = { ...FULL_HEIGHT, left: 0, right: 0 } as const satisfies ViewStyle;
/** How much of a block's own width each of its ends may take from the middle, which moves it. */
const END_SHARE = 0.25;

/** A mouse's cursor, in a browser: React Native's own type knows two of them. */
const cursorOf = (cursor: string): ViewStyle => (Platform.OS === 'web' ? ({ cursor } as unknown as ViewStyle) : {});

const percent = (value: number): `${number}%` => `${value}%`;

/** Name · track: a row's two columns, and the counts' and the hours'. */
const columnsStyle = ({ scale }: RulerLook): ViewStyle => ({ flexDirection: 'row', alignItems: 'center', gap: scale(M.gap) });

export const sideStyle = ({ scale, compact }: RulerLook): ViewStyle => (compact ? {} : { width: scale(M.sideColumn) });
export const trackColumnStyle = ({ compact }: RulerLook): ViewStyle => (compact ? {} : { flex: 1, minWidth: 0 });

/** The counts, the hours and a group's lines, on the tracks' columns. */
export function lineStyle(look: RulerLook): ViewStyle {
  if (look.phone) return { display: 'none' };
  return look.compact ? { gap: look.scale(M.coverage.gap) } : columnsStyle(look);
}

export const lineLabelStyle = ({ theme }: RulerLook): TextStyle =>
  textStyle(theme, { size: M.meta, color: theme.palette.text.secondary });

export const cellsStyle = ({ scale }: RulerLook): ViewStyle => ({
  flexDirection: 'row',
  gap: scale(M.coverage.gap),
  height: scale(M.coverage.height),
});

const cellBoxStyle = ({ scale }: RulerLook): ViewStyle => ({
  flex: 1,
  minWidth: 0,
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: scale(M.coverage.radius),
  borderWidth: BORDER,
  borderColor: 'transparent',
  overflow: 'hidden',
});

export function coverageCellStyle(look: RulerLook, count: number): ViewStyle {
  const { success, action } = look.theme.palette;
  const strength = coverageStrength(count);
  return { ...cellBoxStyle(look), backgroundColor: strength > 0 ? alpha(tintOf(success), strength) : action.hover };
}

/** An hour the host marks is outlined; the hairline is always there, so a mark never shifts a count. */
export const footerCellStyle = (look: RulerLook, marked: boolean): ViewStyle => ({
  ...cellBoxStyle(look),
  borderColor: marked ? look.theme.palette.warning.main : 'transparent',
});

function footerInk(theme: UiTheme, marked: boolean, plain: string): string {
  return marked ? signalInk(theme, 'warning') : plain;
}

export const cellTextStyle = ({ theme }: RulerLook, marked = false): TextStyle =>
  textStyle(theme, {
    size: M.coverage.font,
    weight: marked ? 'medium' : 'normal',
    color: footerInk(theme, marked, theme.palette.text.primary),
  });

export const footerNoteStyle = ({ theme }: RulerLook, marked: boolean): TextStyle =>
  textStyle(theme, { size: M.meta, weight: marked ? 'medium' : 'normal', color: footerInk(theme, marked, theme.palette.text.secondary) });

/** A marked sentence has a bar before it: a shape, so the colour is never the only signal. */
export const footerNoteBoxStyle = ({ theme, scale }: RulerLook, marked: boolean): ViewStyle =>
  marked ? { borderLeftWidth: scale(3), borderLeftColor: theme.palette.warning.main, paddingLeft: scale(6) } : {};

export const trendHeight = ({ scale }: RulerLook): number => scale(M.coverage.height * 1.5);

export const axisStyle = ({ theme, scale }: RulerLook): ViewStyle => ({ height: scale(M.axis.height), marginTop: theme.spacing(0.5) });

/** Room for any "00:00", centred on its hour. */
const AXIS_LABEL = 48;
export function axisLabelStyle({ theme, scale }: RulerLook, at: number): TextStyle {
  const width = scale(AXIS_LABEL);
  return {
    ...textStyle(theme, { size: M.axis.font, color: theme.palette.text.secondary }),
    position: 'absolute',
    left: percent(at),
    width,
    marginLeft: -width / 2,
    textAlign: 'center',
  };
}

export const groupTitleStyle = ({ theme }: RulerLook): TextStyle => ({
  ...textStyle(theme, { size: M.groupTitle, weight: 'medium', color: theme.palette.text.secondary }),
  letterSpacing: M.groupTitle * theme.density.factor * 0.05,
  textTransform: 'uppercase',
  paddingTop: theme.spacing(1.5),
  paddingBottom: theme.spacing(0.5),
});

/** One person's row: name · track, or the name and its actions over the track. */
export function rowStyle(look: RulerLook): ViewStyle {
  const { theme, scale, compact } = look;
  return {
    ...(compact ? { gap: theme.spacing(1) } : columnsStyle(look)),
    paddingVertical: compact ? theme.spacing(1.5) : scale(M.rowPaddingY),
    borderBottomWidth: 1,
    borderBottomColor: theme.palette.divider,
  };
}

/** The name and the row's actions: under it on a wide ruler, beside it on a narrow one. */
export function whoLineStyle(look: RulerLook): ViewStyle {
  const { theme, compact } = look;
  return compact ? { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(1) } : sideStyle(look);
}

export const whoStyle = ({ compact }: RulerLook): ViewStyle => (compact ? { flex: 1, minWidth: 0 } : {});

export function actionsStyle({ theme, scale, compact }: RulerLook): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(1),
    // Two buttons beside a long name wrap before they squeeze it out.
    ...(compact ? { justifyContent: 'flex-end', flexShrink: 1, maxWidth: '60%' } : { paddingTop: scale(M.actionsTop) }),
  };
}

export const actionTextStyle = ({ theme }: RulerLook): TextStyle => textStyle(theme, { size: M.meta, color: theme.palette.text.primary });

const trackHeight = ({ scale, compact }: RulerLook): number => scale(compact ? M.track.compactHeight : M.track.height);
const trackRadius = ({ scale, compact }: RulerLook): number => scale(compact ? M.track.compactRadius : M.track.radius);

export function trackStyle(look: RulerLook, interactive: boolean): ViewStyle {
  return {
    ...trackColumnStyle(look),
    ...(look.compact ? {} : { flexBasis: 0 }),
    height: trackHeight(look),
    borderRadius: trackRadius(look),
    backgroundColor: look.theme.palette.action.hover,
    ...(interactive ? cursorOf('crosshair') : null),
  };
}

/** The hour lines' box: cut to the track's corners, and never what is pressed. */
export const hourLinesStyle = (look: RulerLook): ViewStyle => ({
  ...FILL,
  borderRadius: trackRadius(look),
  overflow: 'hidden',
  pointerEvents: 'none',
});

export const hourLineStyle = ({ theme }: RulerLook, at: number): ViewStyle => ({
  ...FULL_HEIGHT,
  left: percent(at),
  width: 1,
  backgroundColor: theme.palette.divider,
});

interface Span {
  at: number;
  share: number;
}

export function actualStyle({ scale, compact }: RulerLook, span: Span, color: string): ViewStyle {
  return {
    position: 'absolute',
    pointerEvents: 'none',
    left: percent(span.at),
    width: percent(span.share),
    top: scale(compact ? M.actual.compactTop : M.actual.top),
    height: scale(compact ? M.actual.compactHeight : M.actual.height),
    borderRadius: scale(M.actual.radius),
    backgroundColor: color,
  };
}

/** Past this much of the track, a shift's words go before its start: after it there is no room for them. */
const LABEL_FLIP = 75;

/** After where the shift began, on one line; before it near the track's end. */
export function actualLabelBoxStyle({ scale, trackWidth }: RulerLook, at: number): ViewStyle {
  const start = (at / 100) * trackWidth;
  const offset = scale(M.actualLabel.offset);
  const flipped = at > LABEL_FLIP;
  return {
    position: 'absolute',
    pointerEvents: 'none',
    left: flipped ? 0 : start + offset,
    right: flipped ? trackWidth - start + offset : 0,
    alignItems: flipped ? 'flex-end' : 'flex-start',
    top: scale(M.actualLabel.top),
  };
}

export const actualLabelStyle = ({ theme }: RulerLook): TextStyle =>
  textStyle(theme, { size: M.actualLabel.font, color: theme.palette.text.secondary });

/** "Now": under the blocks, so it never crosses a label, and past the track at both ends. */
export const nowStyle = ({ theme, scale }: RulerLook, at: number): ViewStyle => ({
  position: 'absolute',
  pointerEvents: 'none',
  left: percent(at),
  top: scale(-M.now.overhang),
  bottom: scale(-M.now.overhang),
  width: scale(M.now.width),
  backgroundColor: theme.palette.primary.main,
});

const barHeight = ({ scale, compact }: RulerLook): number => scale(compact ? M.block.compactHeight : M.block.height);

export function barStyle(look: RulerLook, { at, share }: Span, movable: boolean): ViewStyle {
  const { scale, compact } = look;
  return {
    ...cursorOf(movable ? 'grab' : 'pointer'),
    position: 'absolute',
    left: percent(at),
    width: percent(share),
    top: scale(compact ? M.block.compactTop : M.block.top),
    height: barHeight(look),
    borderRadius: scale(M.block.radius),
    borderWidth: BORDER,
    paddingHorizontal: scale(M.block.paddingX),
    alignItems: 'center',
    justifyContent: 'center',
  };
}

export const barTextStyle = ({ theme }: RulerLook, color: string): TextStyle =>
  textStyle(theme, { size: M.block.font, weight: 'medium', color, lineHeight: 1.5 });

/** What a bar has for its words, in px of this device. */
export const barRoom = ({ scale, trackWidth }: RulerLook, share: number): number =>
  (share / 100) * trackWidth - 2 * (scale(M.block.paddingX) + BORDER);

/** Where a bar and its neighbours' midpoints are, in px from the inside of the bar's border. */
function barBounds({ trackWidth }: RulerLook, { span, hit }: Pick<DrawnBar, 'span' | 'hit'>) {
  const px = (at: number): number => (at / 100) * trackWidth;
  const start = px(span.at);
  const width = px(span.share);
  return { width, lo: px(hit.lo) - start - BORDER, hi: px(hit.hi) - start - BORDER };
}

const bandHeightStyle = (look: RulerLook): ViewStyle => {
  const reach = Math.max(0, (TAP_FLOOR - barHeight(look)) / 2) + BORDER;
  return { position: 'absolute', top: -reach, bottom: -reach };
};

/**
 * The unseen band a finger can press round a thin bar: 44 tall and at least 44
 * wide, centred on it, and never past the midpoint to a neighbour or the
 * track's ends. A child, not a `hitSlop`: Android cuts a slop to the parent.
 */
export function hitBandStyle(look: RulerLook, bar: Pick<DrawnBar, 'span' | 'hit'>): ViewStyle {
  const { width, lo, hi } = barBounds(look, bar);
  const centre = width / 2 - BORDER;
  const half = Math.max(width, TAP_FLOOR) / 2;
  const left = width > 0 ? Math.max(lo, centre - half) : centre - half;
  const right = width > 0 ? Math.min(hi, centre + half) : centre + half;
  return { ...bandHeightStyle(look), left, width: Math.max(0, right - left) };
}

/**
 * One end of a bar. `reach` is where a finger takes it: 44 wide, mostly outside
 * the bar, so its middle is still there to move. `handle` is the part of it a
 * mouse takes, the web's own, at the bar's edge.
 */
export function endStyles(
  look: RulerLook,
  bar: Pick<DrawnBar, 'span' | 'hit'>,
  side: 'l' | 'r',
  touchOn: boolean,
): { reach: ViewStyle; handle: ViewStyle } {
  const edge = side === 'l' ? 'left' : 'right';
  const cursor = cursorOf('ew-resize');
  const { width, lo, hi } = barBounds(look, bar);
  const handleWidth = Math.min(look.scale(M.handle), (M.handleShare / 100) * width);
  if (!touchOn) {
    return {
      reach: { position: 'absolute', top: -BORDER, bottom: -BORDER, width: handleWidth, [edge]: -BORDER },
      handle: { flex: 1, ...cursor },
    };
  }
  const inside = Math.min(TAP_FLOOR / 2, width * END_SHARE);
  const free = side === 'l' ? -BORDER - lo : hi - (width - BORDER);
  const outside = Math.min(TAP_FLOOR - inside, Math.max(0, free));
  const above = Math.max(0, (TAP_FLOOR - barHeight(look)) / 2);
  return {
    reach: { ...bandHeightStyle(look), width: inside + outside, [edge]: -BORDER - outside },
    handle: { position: 'absolute', top: above, bottom: above, width: handleWidth, [edge]: outside, ...cursor },
  };
}

/** Round the selected bar, and round the one a finger holds. */
export function barRingStyle({ theme, scale }: RulerLook): ViewStyle {
  const reach = -(scale(M.ring) + BORDER);
  return {
    position: 'absolute',
    pointerEvents: 'none',
    top: reach,
    right: reach,
    bottom: reach,
    left: reach,
    borderWidth: scale(M.ring),
    borderColor: theme.palette.primary.main,
    borderRadius: scale(M.block.radius + M.ring),
  };
}

/** The break's box: cut to the bar's corners. */
export const breakClipStyle = ({ scale }: RulerLook): ViewStyle => ({
  ...FILL,
  pointerEvents: 'none',
  borderRadius: scale(M.block.radius) - BORDER,
  overflow: 'hidden',
});

export const breakStyle = ({ at, share }: Span): ViewStyle => ({
  ...FULL_HEIGHT,
  left: percent(at),
  width: percent(share),
  overflow: 'hidden',
});

export function skeletonNameStyle({ theme, scale, compact }: RulerLook): ViewStyle {
  return {
    alignSelf: 'flex-start',
    width: compact ? '60%' : scale(M.sideColumn * 0.6),
    marginRight: compact ? 0 : scale(M.sideColumn * 0.4),
    height: scale(M.name),
    borderRadius: scale(M.skeletonNameRadius),
    backgroundColor: theme.palette.action.hover,
  };
}

export const skeletonTrackStyle = (look: RulerLook): ViewStyle => ({
  ...trackColumnStyle(look),
  height: look.scale(M.track.height),
  borderRadius: look.scale(M.track.radius),
  backgroundColor: look.theme.palette.action.hover,
});
