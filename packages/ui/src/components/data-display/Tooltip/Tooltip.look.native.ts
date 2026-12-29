import type { TextStyle, ViewStyle } from 'react-native';

import type { TooltipVariant } from './Tooltip.base';
import { TOOLTIP_WEIGHT, tooltipSize } from './Tooltip.metrics';
import { plainText } from '../../../platform/text-children';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { contrastText } from '../../../tokens/ink-over';
import { neutralStep } from '../../../tokens/neutral-tones';
import type { UiTheme } from '../../../tokens/theme';

/** How long a hint stays: a base to notice it, plus reading time per character. */
const CLOSE_BASE_MS = 2000;
const CLOSE_PER_CHAR_MS = 80;
const CLOSE_MAX_MS = 20000;
/** For a title whose length cannot be read: an element of its own. */
const CLOSE_UNREAD_MS = 6000;

export function closeDelay(title: React.ReactNode): number {
  const text = plainText(title);
  if (text === null) return CLOSE_UNREAD_MS;
  return Math.min(CLOSE_MAX_MS, CLOSE_BASE_MS + text.length * CLOSE_PER_CHAR_MS);
}

export interface TooltipLook {
  ground: string;
  bubble: ViewStyle;
  text: TextStyle;
}

export function tooltipLook(theme: UiTheme, variant: TooltipVariant, size: string | undefined): TooltipLook {
  const light = variant === 'light';
  const ground = neutralStep(theme, light ? 50 : 900);
  const { fontSize, paddingX, paddingY } = tooltipSize(size);
  const scale = theme.density.factor;
  return {
    ground,
    bubble: {
      backgroundColor: ground,
      borderRadius: theme.spacing(1),
      paddingHorizontal: paddingX * scale,
      paddingVertical: paddingY * scale,
      ...(light && {
        borderWidth: 1,
        borderColor: alpha(theme.palette.divider, 0.2),
        boxShadow: ELEVATION_SHADOWS[4],
      }),
    },
    text: {
      color: contrastText(ground),
      fontFamily: theme.typography.fontFamily,
      fontSize: fontSize * scale,
      fontWeight: TOOLTIP_WEIGHT,
    },
  };
}
