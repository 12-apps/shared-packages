import type { TextStyle, ViewStyle } from 'react-native';

import type { ProgressSize, ProgressVariant } from './Progress.base';
import { progressPaint, type ProgressRole } from './Progress.paint';
import {
  BAR_GLOW,
  CIRCULAR_GLOW,
  LABEL_FONT_WEIGHT,
  PROGRESS_SIZES,
  SEGMENT_GLOW,
  progressPalette,
} from './Progress.metrics';
import { timedTrack, type TimedFill } from './Progress.timed';
import { MUI_TYPE } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import { mutedHere, wordHere } from '../../../tokens/words-on-fill';

/** `0 0 <blur>px <spread>px` in the role's glow, the string both renderers write. */
const glowShadow = (
  theme: UiTheme,
  role: ProgressRole,
  { blur, spread, alpha: a }: { blur: number; spread: number; alpha: number },
): string => `0 0 ${blur}px ${spread}px ${progressPaint(theme, role).glow(a)}`;

/** The track's colour: what the caller named, else the tint of the bar's own role. */
const trackPaint = (theme: UiTheme, color: ColorValue, name: ColorValue | 'divider' | undefined): string => {
  if (name === undefined) return progressPaint(theme, progressPalette(theme, color)).track;
  return name === 'divider' ? theme.palette.divider : progressPalette(theme, name).main;
};

/** The unfilled track a linear bar runs in. */
export function trackStyle(
  theme: UiTheme,
  size: ProgressSize,
  color: ColorValue,
  { fillMs, track }: TimedFill = {},
): ViewStyle {
  const { height } = PROGRESS_SIZES[size];
  const name = fillMs === undefined ? undefined : timedTrack(track);
  return {
    width: '100%',
    height,
    borderRadius: height / 2,
    backgroundColor: trackPaint(theme, color, name),
    // The bar inherits the track's radius on the web; here it is clipped to it.
    overflow: 'hidden',
  };
}

/**
 * What the web's `barVariantStyles` paint. `gradient` is the one honest gap:
 * React Native core has no gradient fill, so it takes the first stop.
 */
function barPaint(variant: ProgressVariant, { fill, glass }: ReturnType<typeof progressPaint>): ViewStyle {
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: glass.fill,
        borderWidth: 1,
        borderColor: glass.line,
      };
    default:
      return { backgroundColor: fill };
  }
}

/** The bar itself: the variant's paint, the glow, and the height of its track. */
export function barStyle(
  theme: UiTheme,
  a: { variant: ProgressVariant; size: ProgressSize; color: ColorValue; glow: boolean },
): ViewStyle {
  const palette = progressPalette(theme, a.color);
  const { height } = PROGRESS_SIZES[a.size];
  return {
    height: '100%',
    borderRadius: height / 2,
    ...barPaint(a.variant, progressPaint(theme, palette)),
    ...(a.glow ? { boxShadow: glowShadow(theme, palette, BAR_GLOW) } : {}),
  };
}

/** A bar that fills by itself: a straight moving edge, in the muted ink while it is held. */
export const timedBarStyle = (theme: UiTheme, paused: boolean | undefined): ViewStyle => ({
  borderRadius: 0,
  ...(paused ? { backgroundColor: mutedHere(theme) } : {}),
});

/** One segment of the segmented variant: filled with the hue, or a tenth of it. */
export function segmentStyle(
  theme: UiTheme,
  a: { size: ProgressSize; color: ColorValue; filled: boolean; glow: boolean },
): ViewStyle {
  const palette = progressPalette(theme, a.color);
  const { fill, track } = progressPaint(theme, palette);
  const { height } = PROGRESS_SIZES[a.size];
  return {
    flex: 1,
    height,
    borderRadius: height / 2,
    backgroundColor: a.filled ? fill : track,
    ...(a.glow && a.filled ? { boxShadow: glowShadow(theme, palette, SEGMENT_GLOW) } : {}),
  };
}

/** The circular arc's glow: the web's `drop-shadow`, as a box shadow round the dial. */
export function circularGlowStyle(theme: UiTheme, color: ColorValue): ViewStyle {
  return { boxShadow: `0 0 ${CIRCULAR_GLOW.blur}px ${progressPaint(theme, progressPalette(theme, color)).glow(CIRCULAR_GLOW.alpha)}` };
}

/**
 * The label: MUI's `caption` ratios at the size's own step, in semibold. The
 * circular variant sets it in the muted ink, as `color="text.secondary"` does.
 */
export function labelStyle(theme: UiTheme, size: ProgressSize, muted = false): TextStyle {
  const fontSize = PROGRESS_SIZES[size].fontSize;
  const caption = MUI_TYPE.caption;
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * caption.lineHeight,
    letterSpacing: fontSize * caption.letterSpacingEm,
    fontWeight: String(LABEL_FONT_WEIGHT) as TextStyle['fontWeight'],
    textAlign: 'center',
    color: muted ? mutedHere(theme) : wordHere(theme, 'primary'),
  };
}
