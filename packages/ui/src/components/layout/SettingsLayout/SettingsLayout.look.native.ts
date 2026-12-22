import type { TextStyle, ViewStyle } from 'react-native';

import { readableStatusInk, type SettingsNavStatus } from './SettingsLayout.base';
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
import { holdContrast, pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/hover-fill';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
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
    default:
      return palette.warning.main;
  }
}

/** Each situation's mark, by SHAPE as well as colour: `new` is a hollow ring, `attention` the largest dot. */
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

/** The theme's soft warning ground, as the web's `softSignal` blends it. */
function softWarning({ palette }: UiTheme): string {
  return blend(palette.background.paper, tintOf(palette.warning), STATUS_MARK_SOFT_OPACITY);
}

/** 13px body text, with no tracking: the web's chip is a button, which drops the body's letter spacing. */
function smallTextStyle(theme: UiTheme, fontSize: number): TextStyle {
  return { ...muiTypeStyle(theme, 'body1', fontSize), letterSpacing: 0 };
}

/** The visible word: 13px bold, in an ink that reads on the panel, the attention chip and the selected row. */
export function statusWordStyle(theme: UiTheme): TextStyle {
  const { palette } = theme;
  const { paper } = palette.background;
  return {
    ...smallTextStyle(theme, STATUS_WORD.fontSize),
    fontWeight: `${STATUS_WORD.weight}`,
    flexShrink: 0,
    color: readableStatusInk(
      palette,
      () => [paper, softWarning(theme), blend(paper, tintOf(palette.primary), SELECTED_ROW_OPACITY)],
      theme.contrast.text,
    ),
  };
}

/** What a chip is drawn for. */
export interface ChipState {
  readonly active: boolean;
  readonly attention: boolean;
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

function chipTone(theme: UiTheme, { active, attention }: ChipState): ViewStyle {
  const { primary, warning, divider } = theme.palette;
  if (active) {
    return {
      backgroundColor: alpha(tintOf(primary), CHIP_TONE.activeFill),
      borderColor: alpha(primary.main, CHIP_TONE.activeBorder),
    };
  }
  if (attention) {
    return { backgroundColor: softWarning(theme), borderColor: alpha(warning.main, CHIP_TONE.attentionBorder) };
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

/**
 * The open chip's ink, held at the theme's `contrast.text` as the web's
 * `openInk` is: on its own wash, and on the press wash that replaces it.
 */
function openChipInk({ palette, contrast }: UiTheme): string {
  const { action, mode, primary } = palette;
  const pages = pageGrounds({ palette });
  const washes = pages.map((page) => blend(page, tintOf(primary), CHIP_TONE.activeFill));
  return holdContrast(primary[mode === 'dark' ? 'light' : 'dark'], [...washes, ...paintedOver([action.hover], pages)], contrast.text, ABSOLUTE_INK);
}

export function chipTextStyle(theme: UiTheme, active: boolean): TextStyle {
  return {
    ...smallTextStyle(theme, CHIP.fontSize),
    fontWeight: `${active ? CHIP.activeWeight : CHIP.weight}`,
    color: active ? openChipInk(theme) : theme.palette.text.secondary,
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
