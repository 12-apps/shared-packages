import type { TextStyle, ViewStyle } from 'react-native';

import { readableStatusInk, type SettingsNavStatus, type StatusTone } from './SettingsLayout.base';
import {
  CHIP,
  CHIP_HEIGHT,
  CHIP_TONE,
  SELECTED_ROW_OPACITY,
  STATUS_MARK_SIZES,
  STATUS_RING_WIDTH,
  STATUS_WORD,
  STRIP,
  TOUCH_TARGET,
} from './SettingsLayout.metrics';
import { alpha, blend } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { STATUS_MARK_SOFT_OPACITY } from '../../data-display/StatusMark/StatusMark.metrics';

type DrawnStatus = Exclude<SettingsNavStatus, 'locked'>;

function statusColor({ palette }: UiTheme, status: DrawnStatus): string {
  switch (status) {
    case 'ok':
      return palette.success.main;
    case 'off':
      return palette.text.disabled;
    case 'new':
      return palette.primary.main;
    case 'down':
      return palette.danger.main;
    default:
      return palette.warning.main;
  }
}

/** Each situation's mark, by SHAPE as well as colour: `new` is a hollow ring, `attention` and `down` the largest dots. */
export function statusMarkStyle(theme: UiTheme, status: DrawnStatus): ViewStyle {
  const size = STATUS_MARK_SIZES[status];
  const color = statusColor(theme, status);
  return {
    width: size,
    height: size,
    borderRadius: size / 2,
    flexShrink: 0,
    ...(status === 'new'
      ? { borderWidth: STATUS_RING_WIDTH, borderColor: color, backgroundColor: 'transparent' }
      : { backgroundColor: color }),
  };
}

/** The palette colour of a tone: native names MUI's `error` `danger`. */
function toneColor({ palette }: UiTheme, tone: StatusTone): UiPaletteColor {
  return tone === 'error' ? palette.danger : palette.warning;
}

/** The theme's soft warning or error ground, as the web's `softSignal` blends it. */
function softTone(theme: UiTheme, tone: StatusTone): string {
  return blend(theme.palette.background.paper, toneColor(theme, tone).main, STATUS_MARK_SOFT_OPACITY);
}

/** The ink of what is open, a chip's or a row's: the primary's step that reads on its own wash. */
export function openInk({ palette: { mode, primary } }: UiTheme): string {
  return primary[mode === 'dark' ? 'light' : 'dark'];
}

/** Small body text, with no tracking: the web draws it with `font: inherit` or in a button, which drop the body's letter spacing. */
export function smallTextStyle(theme: UiTheme, fontSize: number): TextStyle {
  return { ...muiTypeStyle(theme, 'body1', fontSize), letterSpacing: 0 };
}

/** The visible word: 13px bold, in an ink that reads on the panel, its own chip and the selected row. */
export function statusWordStyle(theme: UiTheme, tone: StatusTone = 'warning'): TextStyle {
  const { palette } = theme;
  const { paper } = palette.background;
  return {
    ...smallTextStyle(theme, STATUS_WORD.fontSize),
    fontWeight: `${STATUS_WORD.weight}`,
    flexShrink: 0,
    color: readableStatusInk(
      palette,
      () => [paper, softTone(theme, tone), blend(paper, palette.primary.main, SELECTED_ROW_OPACITY)],
      toneColor(theme, tone),
    ),
  };
}

/** What a chip is drawn for. */
export interface ChipState {
  readonly active: boolean;
  /** The signal of a chip that asks the store to act (`attention`, `down`), else none. */
  readonly tone?: StatusTone;
}

/** The pressable box: the whole touch target, round the shorter pill drawn in its middle. */
export const CHIP_TARGET: ViewStyle = {
  minHeight: TOUCH_TARGET,
  justifyContent: 'center',
  flexShrink: 0,
  borderRadius: CHIP.radius,
  // A browser's focus ring would sit outside the box, where the strip clips it.
  outlineOffset: -STATUS_RING_WIDTH,
};

function chipTone(theme: UiTheme, { active, tone }: ChipState): ViewStyle {
  const { primary, divider } = theme.palette;
  if (active) {
    return {
      backgroundColor: alpha(primary.main, CHIP_TONE.activeFill),
      borderColor: alpha(primary.main, CHIP_TONE.activeBorder),
    };
  }
  if (tone !== undefined) {
    const border = tone === 'error' ? CHIP_TONE.downBorder : CHIP_TONE.attentionBorder;
    return { backgroundColor: softTone(theme, tone), borderColor: alpha(toneColor(theme, tone).main, border) };
  }
  return { backgroundColor: 'transparent', borderColor: divider };
}

export function chipPillStyle(theme: UiTheme, state: ChipState): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: CHIP_HEIGHT,
    gap: theme.spacing(CHIP.gap),
    paddingHorizontal: theme.spacing(CHIP.paddingX),
    borderRadius: CHIP.radius,
    borderWidth: 1,
    ...chipTone(theme, state),
  };
}

export function chipTextStyle(theme: UiTheme, active: boolean): TextStyle {
  return {
    ...smallTextStyle(theme, CHIP.fontSize),
    fontWeight: `${active ? CHIP.activeWeight : CHIP.weight}`,
    color: active ? openInk(theme) : theme.palette.text.secondary,
  };
}

/** The strip's row, in px: the hook that centres a chip counts with the same numbers. */
export interface StripSpacing {
  readonly gap: number;
  readonly start: number;
  readonly end: number;
}

export function stripSpacing({ spacing }: UiTheme): StripSpacing {
  return { gap: spacing(STRIP.gap), start: spacing(STRIP.paddingStart), end: spacing(STRIP.paddingEnd) };
}

/** No vertical padding: the chips' touch target is already taller than the web's padded strip. */
export function stripRowStyle({ gap, start, end }: StripSpacing): ViewStyle {
  return { flexDirection: 'row', alignItems: 'center', gap, paddingStart: start, paddingEnd: end };
}
