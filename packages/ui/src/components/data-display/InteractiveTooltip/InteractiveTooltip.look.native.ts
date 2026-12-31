import type { TextStyle, ViewStyle } from 'react-native';

import type { InteractiveTooltipVariant } from './InteractiveTooltip.base';
import { BORDER_ALPHA, GLOW, RADIUS_UNITS, SHADOWS } from './InteractiveTooltip.metrics';
import { bubblePaint, type BubbleRequest } from '../../../tokens/bubble';
import { MUI_TYPE } from '../../../tokens/mui-type';
import { drop, shadowAt } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { TOOLTIP_WEIGHT, tooltipSize } from '../Tooltip/Tooltip.metrics';

/** Nothing blurs what is behind a bubble on a device, so its `glass` is the paper itself. */
const GROUNDS: Record<InteractiveTooltipVariant, BubbleRequest> = {
  default: { ground: 'inverse' },
  dark: { ground: 'black', edge: BORDER_ALPHA.dark },
  light: { ground: 'white', edge: BORDER_ALPHA.light },
  glass: { ground: 'paper', edge: BORDER_ALPHA.glass },
};

export interface BubbleLook {
  ground: string;
  bubble: ViewStyle;
  /** The text's own margin inside the bubble. */
  padding: ViewStyle;
  text: TextStyle;
  radius: number;
  border: number;
}

export function bubbleLook(
  theme: UiTheme,
  variant: InteractiveTooltipVariant,
  size: string | undefined,
  glow: boolean,
): BubbleLook {
  const { ground, ink, edge: border, glow: halo } = bubblePaint(theme, { ...GROUNDS[variant], glow: glow ? GLOW.alpha : undefined });
  const { fontSize, paddingX, paddingY } = tooltipSize(size);
  const { factor } = theme.density;
  const shadow = SHADOWS[variant];
  const radius = theme.spacing(RADIUS_UNITS);
  return {
    ground,
    bubble: {
      backgroundColor: ground,
      borderRadius: radius,
      ...(border && { borderWidth: 1, borderColor: border }),
      boxShadow: halo
        ? [
            {
              offsetX: 0,
              offsetY: 0,
              blurRadius: GLOW.blur,
              spreadDistance: GLOW.spread,
              color: halo,
            },
          ]
        : drop(shadow.y, shadow.blur, shadowAt(shadow.alpha)),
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
  };
}
