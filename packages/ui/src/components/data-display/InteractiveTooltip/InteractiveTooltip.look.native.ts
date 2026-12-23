import type { TextStyle, ViewStyle } from 'react-native';

import type { InteractiveTooltipVariant } from './InteractiveTooltip.base';
import { BORDER_ALPHA, GLOW, RADIUS_UNITS, SHADOWS } from './InteractiveTooltip.metrics';
import { alpha } from '../../../tokens/color';
import { contrastText } from '../../../tokens/ink-over';
import { MUI_TYPE } from '../../../tokens/mui-type';
import { neutralTones } from '../../../tokens/neutral-tones';
import { BLACK, WHITE, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { TOOLTIP_WEIGHT, tooltipSize } from '../Tooltip/Tooltip.metrics';

interface Surface {
  ground: string;
  ink: string;
  border?: string;
}

function surfaceOf(theme: UiTheme, variant: InteractiveTooltipVariant): Surface {
  const { inverseSurface, subtle } = neutralTones(theme);
  switch (variant) {
    case 'dark':
      return { ground: BLACK, ink: WHITE, border: alpha(WHITE, BORDER_ALPHA.dark) };
    case 'light':
      return { ground: WHITE, ink: inverseSurface, border: alpha(subtle, BORDER_ALPHA.light) };
    case 'glass':
      return {
        ground: theme.palette.background.paper,
        ink: theme.palette.text.primary,
        border: alpha(theme.palette.divider, BORDER_ALPHA.glass),
      };
    default:
      return { ground: inverseSurface, ink: contrastText(inverseSurface, theme.contrast.large) };
  }
}

export interface BubbleLook {
  bubble: ViewStyle;
  /** The text's own margin inside the bubble. */
  padding: ViewStyle;
  text: TextStyle;
  radius: number;
  border: number;
  /** The bubble's fill, which what the host puts in it is read on. */
  ground: string;
}

export function bubbleLook(
  theme: UiTheme,
  variant: InteractiveTooltipVariant,
  size: string | undefined,
  glow: boolean,
): BubbleLook {
  const { ground, ink, border } = surfaceOf(theme, variant);
  const { fontSize, paddingX, paddingY } = tooltipSize(size);
  const { factor } = theme.density;
  const shadow = SHADOWS[variant];
  const radius = theme.spacing(RADIUS_UNITS);
  return {
    bubble: {
      backgroundColor: ground,
      borderRadius: radius,
      ...(border && { borderWidth: 1, borderColor: border }),
      boxShadow: glow
        ? [
            {
              offsetX: 0,
              offsetY: 0,
              blurRadius: GLOW.blur,
              spreadDistance: GLOW.spread,
              color: alpha(theme.palette.primary.main, GLOW.alpha),
            },
          ]
        : drop(shadow.y, shadow.blur, alpha(BLACK, shadow.alpha)),
    },
    padding: { paddingHorizontal: paddingX * factor, paddingVertical: paddingY * factor },
    text: {
      color: ink,
      fontFamily: theme.typography.fontFamily,
      fontSize: fontSize * factor,
      lineHeight: fontSize * factor * MUI_TYPE.body1.lineHeight,
      fontWeight: TOOLTIP_WEIGHT,
    },
    radius,
    border: border ? 1 : 0,
    ground,
  };
}
