import type { TextStyle, ViewStyle } from 'react-native';

import type { SliderBaseProps } from './Slider.base';
import { geometryFor, labelScaleFor, type SliderGeometry } from './Slider.metrics';
import { alpha, blend, darken, lighten } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { inkOver, type UiTheme } from '../../../tokens/theme';

/**
 * WHAT A NATIVE `Slider` PAINTS.
 *
 * The web hands MUI's `Slider` a style object; React Native has no slider to
 * hand one to, so the rail, the track, the thumbs, the marks and the value
 * bubble are drawn from here, off the same table (`Slider.metrics.ts`).
 */
type LookFlags = Required<Pick<SliderBaseProps, 'color' | 'variant' | 'glow' | 'glass' | 'gradient'>> &
  Pick<SliderBaseProps, 'size' | 'disabled' | 'track'>;

export interface SliderLook {
  theme: UiTheme;
  flags: LookFlags;
  main: string;
  light: string;
  contrastText: string;
  geometry: SliderGeometry;
  vertical: boolean;
}

/** The smallest thing a finger can be asked to hit. */
export const TOUCH_TARGET = 44;
/** MUI's own padding around the rail under a coarse pointer, both sides. */
const TOUCH_PADDING = 40;
/** The least a mark's words are given before they wrap. */
const MARK_LABEL_MIN = 64;

export function sliderLook(theme: UiTheme, flags: LookFlags & Pick<SliderBaseProps, 'orientation'>): SliderLook {
  const { main, light, contrastText } = theme.palette[flags.color] ?? theme.palette.primary;
  return {
    theme,
    flags,
    main,
    light,
    contrastText,
    geometry: geometryFor(flags.size),
    vertical: flags.orientation === 'vertical',
  };
}

/** The slider's thickness: the rail and room for a finger. */
export const crossSize = ({ geometry }: SliderLook): number =>
  Math.max(TOUCH_TARGET, geometry.heightPx + TOUCH_PADDING);

/** `percent` of the way along the rail. */
const along = (vertical: boolean, percent: number): ViewStyle =>
  vertical ? { bottom: `${percent}%` } : { left: `${percent}%` };

/** A `length` by `thickness` bar centred on the rail's line at `percent`. */
function centredAt(look: SliderLook, percent: number, length: number, thickness: number): ViewStyle {
  const offAxis = (crossSize(look) - thickness) / 2;
  return look.vertical
    ? { position: 'absolute', bottom: `${percent}%`, marginBottom: -length / 2, height: length, left: offAxis, width: thickness }
    : { position: 'absolute', left: `${percent}%`, marginLeft: -length / 2, width: length, top: offAxis, height: thickness };
}

/** The bar's stretch from `start` to `end` percent, centred across the slider. */
function stretch(look: SliderLook, start: number, end: number): ViewStyle {
  const { heightPx } = look.geometry;
  const offAxis = (crossSize(look) - heightPx) / 2;
  const base: ViewStyle = {
    position: 'absolute',
    borderRadius: heightPx / 2,
    pointerEvents: 'none',
    ...along(look.vertical, start),
  };
  return look.vertical
    ? { ...base, height: `${end - start}%`, left: offAxis, width: heightPx }
    : { ...base, width: `${end - start}%`, top: offAxis, height: heightPx };
}

/** Where the marks' words start, across the slider. */
const wordsTop = (look: SliderLook): number =>
  crossSize(look) / 2 +
  Math.max(look.geometry.thumbSizePx, look.geometry.markHeightPx) / 2 +
  look.theme.spacing(1);

/** The area the finger works in, with room under it for the marks' words. */
export function areaStyle(look: SliderLook, labelled: boolean, wordsHeight = 0): ViewStyle {
  const cross = crossSize(look);
  if (look.vertical) return { width: cross, minHeight: TOUCH_TARGET, marginRight: labelled ? cross : 0 };
  // Words that wrap push what follows the slider down instead of covering it.
  const words = Math.max(20, wordsTop(look) + wordsHeight - cross);
  return { height: cross, marginBottom: labelled ? words : 0 };
}

export function railStyle(look: SliderLook): ViewStyle {
  const { theme, flags } = look;
  const { action, background, divider } = theme.palette;
  const base: ViewStyle = { ...stretch(look, 0, 100), backgroundColor: alpha(action.disabled, 0.3) };
  if (!flags.glass) return base;
  return {
    ...base,
    backgroundColor: alpha(background.paper, 0.1),
    borderWidth: 1,
    borderColor: alpha(divider, 0.2),
  };
}

/** The filled part. A gradient paints its first stop flat; a disabled one greys out. */
function trackFill({ theme, flags, main, light }: SliderLook): string {
  if (flags.gradient) return light;
  if (flags.glass) return alpha(main, 0.8);
  if (flags.disabled) return theme.palette.grey[400];
  if (flags.track === 'inverted') return theme.mode === 'dark' ? darken(main, 0.5) : lighten(main, 0.62);
  return main;
}

export function trackStyle(look: SliderLook, start: number, end: number): ViewStyle {
  const { flags, main, light } = look;
  return {
    ...stretch(look, start, end),
    backgroundColor: trackFill(look),
    ...(flags.glow && {
      boxShadow: `0 0 10px ${alpha(main, 0.6)}, inset 0 0 10px ${alpha(main, 0.2)}`,
    }),
    ...(flags.glass && { borderWidth: 1, borderColor: alpha(light, 0.3) }),
  };
}

/** The invisible square a finger lands on, around the thumb it moves. */
export const thumbHitStyle = (look: SliderLook, percent: number): ViewStyle => ({
  ...centredAt(look, percent, TOUCH_TARGET, TOUCH_TARGET),
  alignItems: 'center',
  justifyContent: 'center',
});

export function thumbStyle(look: SliderLook, active: boolean): ViewStyle {
  const { theme, flags, main, light, geometry } = look;
  const halo = flags.glow ? `0 0 20px ${alpha(main, 0.6)}, ` : '';
  const base: ViewStyle = {
    width: geometry.thumbSizePx,
    height: geometry.thumbSizePx,
    borderRadius: geometry.thumbSizePx / 2,
    backgroundColor: ABSOLUTE_INK.white,
    borderWidth: 2,
    borderColor: main,
    boxShadow: active
      ? `${ELEVATION_SHADOWS[4]}, ${halo}0 0 0 8px ${alpha(main, 0.15)}`
      : ELEVATION_SHADOWS[2],
    ...(active && { transform: [{ scale: 1.15 }] }),
  };
  if (flags.gradient) return { ...base, backgroundColor: light, borderWidth: 0 };
  if (!flags.glass) return base;
  return {
    ...base,
    backgroundColor: alpha(theme.palette.background.paper, 0.9),
    borderColor: alpha(main, 0.8),
  };
}

export function markStyle(look: SliderLook, percent: number, active: boolean): ViewStyle {
  const { theme, flags, main, light, geometry } = look;
  const wide = flags.variant === 'marks';
  const resting = centredAt(look, percent, wide ? 3 : 2, geometry.markHeightPx);
  const base: ViewStyle = { ...resting, borderRadius: 1, pointerEvents: 'none' };
  if (!active) return { ...base, backgroundColor: alpha(theme.palette.action.disabled, 0.5) };
  return {
    ...base,
    ...centredAt(look, percent, wide ? 4 : 2, geometry.markHeightPx + 2),
    backgroundColor: flags.gradient ? light : main,
    ...(flags.glow && { boxShadow: `0 0 8px ${alpha(main, 0.5)}` }),
  };
}

/** The box a mark's words wrap in: as wide as the marks are apart. */
export function markLabelBox(look: SliderLook, percent: number, gap: number): ViewStyle {
  if (look.vertical) {
    return {
      ...centredAt(look, percent, TOUCH_TARGET, 0),
      left: wordsTop(look),
      width: MARK_LABEL_MIN,
      justifyContent: 'center',
      pointerEvents: 'none',
    };
  }
  const width = Math.max(MARK_LABEL_MIN, gap);
  return {
    position: 'absolute',
    left: `${percent}%`,
    top: wordsTop(look),
    width,
    marginLeft: -width / 2,
    alignItems: 'center',
    pointerEvents: 'none',
  };
}

export function markLabelStyle(look: SliderLook, active: boolean): TextStyle {
  const { theme, flags, main, vertical } = look;
  const fontSize = labelScaleFor(flags.size).markFont;
  return {
    color: active ? main : theme.palette.text.secondary,
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * 1.43,
    fontWeight: active ? '600' : '500',
    textAlign: vertical ? 'left' : 'center',
    userSelect: 'none',
  };
}

/** The bubble's fill: the accent, or the gradient's first stop. */
function bubbleFill({ flags, main, light }: SliderLook): string {
  return flags.gradient ? light : main;
}

/** How much of a glass bubble, its text included, is laid over what is behind it. */
const GLASS_BUBBLE_OPACITY = 0.9;

/** The ink on a glass bubble: ink and fill both let the page through, so they are read as they show over it and over the paper. */
function glassBubbleInk({ theme, main, contrastText }: SliderLook): string {
  const { default: page, paper } = theme.palette.background;
  const { brand } = resolveContrast(theme.contrast);
  const shows = (typed: string): number => {
    const [ink = typed] = paintedOver([typed], [main]);
    return Math.min(...[page, paper].map((under) => worstRatio(blend(under, ink, GLASS_BUBBLE_OPACITY), [blend(under, main, GLASS_BUBBLE_OPACITY)], brand)));
  };
  if (shows(contrastText) >= brand) return contrastText;
  return shows(ABSOLUTE_INK.white) > shows(ABSOLUTE_INK.black) ? ABSOLUTE_INK.white : ABSOLUTE_INK.black;
}

/** The room a bubble may be drawn in, and where in it the thumb's middle is. */
export interface BubbleRoom {
  width: number;
  thumb: number;
}

/**
 * The strip over the slider the bubble lies in: as wide as the slider itself,
 * so a long value has the room to stay on one line and never leaves the page.
 */
export function bubbleRoomStyle(look: SliderLook, room: BubbleRoom): ViewStyle {
  const { flags, geometry } = look;
  const { boxPx } = labelScaleFor(flags.size);
  // The teardrop's point is its corner: half a diagonal below its middle.
  const gap = flags.gradient ? boxPx / 2 : boxPx * (Math.SQRT1_2 - 0.5);
  return {
    position: 'absolute',
    bottom: (TOUCH_TARGET + geometry.thumbSizePx) / 2 + gap,
    left: TOUCH_TARGET / 2 - room.thumb,
    width: room.width,
    pointerEvents: 'none',
  };
}

/** Where a bubble `width` wide starts: over the thumb, moved in at the ends when it is long. */
function bubbleStart(look: SliderLook, { width: room, thumb }: BubbleRoom, width: number): number {
  const centred = thumb - width / 2;
  if (width <= labelScaleFor(look.flags.size).boxPx) return centred;
  return Math.max(0, Math.min(centred, room - width));
}

/** Half the width of the point, which is a square of half the disc turned on its corner. */
const pointHalf = (radius: number): number => radius * Math.SQRT1_2;

/** The corner under a long bubble's end: squarer as the thumb nears it, so the point never sticks out. */
function cornerNear(radius: number, distance: number): number {
  const half = pointHalf(radius);
  const roundness = Math.max(0, Math.min(1, (distance - half) / (radius - half)));
  return 4 + (radius - 4) * roundness;
}

/** The value bubble: a disc as wide as its text, or a rounded box with `gradient`. */
export function bubbleStyle(look: SliderLook, room: BubbleRoom, width: number): ViewStyle {
  const { flags, main, theme } = look;
  const { boxPx } = labelScaleFor(flags.size);
  const start = bubbleStart(look, room, width);
  const toLeft = room.thumb - start;
  return {
    alignSelf: 'flex-start',
    // Moved, not given a margin: a margin would take its width from the text.
    left: start,
    minWidth: boxPx,
    height: boxPx,
    paddingHorizontal: theme.spacing(0.75),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: flags.gradient ? 8 : boxPx / 2,
    ...(!flags.gradient && width > boxPx && {
      borderBottomLeftRadius: cornerNear(boxPx / 2, toLeft),
      borderBottomRightRadius: cornerNear(boxPx / 2, width - toLeft),
    }),
    backgroundColor: bubbleFill(look),
    boxShadow: `${ELEVATION_SHADOWS[2]}, 0 0 10px ${alpha(main, 0.2)}`,
    // On the whole, or the point would show through the disc it overlaps.
    ...(flags.glass && !flags.gradient && { opacity: GLASS_BUBBLE_OPACITY }),
  };
}

/** The corner that makes the disc a teardrop, and stays over the thumb. */
export function bubblePointStyle(look: SliderLook, room: BubbleRoom, width: number): ViewStyle {
  const radius = labelScaleFor(look.flags.size).boxPx / 2;
  const half = pointHalf(radius);
  const toLeft = room.thumb - bubbleStart(look, room, width);
  const middle = Math.max(half, Math.min(toLeft, Math.max(width, 2 * radius) - half));
  return {
    position: 'absolute',
    left: middle - radius / 2,
    top: radius * (0.5 + Math.SQRT1_2),
    width: radius,
    height: radius,
    backgroundColor: bubbleFill(look),
    transform: [{ rotate: '45deg' }],
  };
}

export function bubbleTextStyle(look: SliderLook): TextStyle {
  const { theme, flags, main, light, contrastText } = look;
  const { fontPx } = labelScaleFor(flags.size);
  return {
    color: flags.glass && !flags.gradient ? glassBubbleInk(look) : inkOver([flags.gradient ? light : main], contrastText),
    fontFamily: theme.typography.fontFamily,
    fontSize: fontPx,
    lineHeight: fontPx * 1.2,
    fontWeight: '600',
  };
}

/** Large enough that the value beside the label loses no whole pixel to the shared shrink. */
const LABEL_SHRINKS_FIRST = 1_000_000;

/**
 * MUI's `body2`: the label in the primary ink at 500, the value in the secondary
 * at 400. `beside` is a value that shares its row with a label.
 */
export function headerTextStyle(theme: UiTheme, part: 'label' | 'value', beside = false): TextStyle {
  const label = part === 'label';
  return {
    color: label ? theme.palette.text.primary : theme.palette.text.secondary,
    fontFamily: theme.typography.fontFamily,
    fontSize: 14,
    lineHeight: 14 * 1.43,
    fontWeight: label ? '500' : '400',
    // A long label wraps beside the value instead of pushing it off the row. The
    // value keeps to one line until it needs three fifths of the row, then wraps too,
    // and gives up more only when a long word of the label can shrink no further.
    ...(label
      ? { flexShrink: LABEL_SHRINKS_FIRST }
      : { flexShrink: 1, maxWidth: beside ? '60%' : '100%', textAlign: 'right' }),
  };
}
