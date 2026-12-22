import type { TextStyle, ViewStyle } from 'react-native';

import type { SonnerType, SonnerVariant } from './Sonner.base';
import {
  SONNER,
  SONNER_ACTIONS,
  SONNER_GLASS,
  SONNER_MINIMAL,
  SONNER_MORE,
  SONNER_MUI,
  SONNER_TEXT,
} from './Sonner.metrics';
import type { IconName } from '../../../icons/Icon.types';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { BUTTON_FONT_WEIGHT, BUTTON_LINE_HEIGHT, BUTTON_SIZES, buttonPalette } from '../../form/Button/Button.metrics';
import { paintFor } from '../../form/Button/Button.native';

/** The paint, kept apart from the structure: the web's `sx`, on `UiTheme`. */

/** The glyph of a type and its colour; `null` for the ones that have none. */
export function sonnerGlyph(theme: UiTheme, type: SonnerType): { name: IconName; color: string } | null {
  const { success, danger, warning, info } = theme.palette;
  switch (type) {
    case 'success':
      return { name: 'CheckCircle', color: success.main };
    case 'error':
      return { name: 'Error', color: danger.main };
    case 'warning':
      return { name: 'Warning', color: warning.main };
    case 'info':
      return { name: 'Info', color: info.main };
    default:
      return null;
  }
}

/** The opaque paper every toast stands on, and the "+N more" line with them. */
const paperStyle = (theme: UiTheme): ViewStyle => ({
  borderRadius: theme.spacing(SONNER.radiusUnits),
  borderWidth: SONNER.borderWidth,
  borderColor: theme.palette.divider,
  backgroundColor: theme.palette.background.paper,
  boxShadow: SONNER_MUI.shadow,
});

/**
 * `glass` is the paper with its primary hairline, OPAQUE: the web's 0.1 wash is
 * readable only over its blur, a device has no backdrop filter, and a
 * see-through toast is a defect (ADR 0128).
 */
function variantStyle(theme: UiTheme, variant: SonnerVariant): ViewStyle {
  const primary = theme.palette.primary.main;
  switch (variant) {
    case 'glass':
      return { ...paperStyle(theme), borderColor: alpha(primary, SONNER_GLASS.borderAlpha) };
    case 'minimal':
      return {
        backgroundColor: theme.palette.background.default,
        borderLeftWidth: SONNER_MINIMAL.barWidth,
        borderLeftColor: primary,
      };
    default:
      return paperStyle(theme);
  }
}

/** The toast. Across a phone it takes the width it is given; from `sm` it is 356 to 400. */
export const sonnerRootStyle = (theme: UiTheme, variant: SonnerVariant, compact: boolean): ViewStyle => ({
  ...variantStyle(theme, variant),
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: theme.spacing(SONNER.gapUnits),
  padding: theme.spacing(SONNER.paddingUnits),
  minWidth: compact ? 0 : SONNER.minWidth,
  maxWidth: compact ? '100%' : SONNER.maxWidth,
});

/** A caller's own icon, when it is text. */
export const iconTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.primary,
});

export const titleStyle = (theme: UiTheme, important: boolean): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  fontWeight: `${important ? SONNER_TEXT.importantWeight : SONNER_TEXT.titleWeight}`,
  color: theme.palette.text.primary,
});

export const descriptionStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', SONNER_TEXT.descriptionSize),
  color: theme.palette.text.secondary,
});

/** Twice the web's gap between two rows of buttons, so the touch areas around them do not meet. */
export const actionsStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  columnGap: theme.spacing(SONNER_ACTIONS.gapUnits),
  rowGap: 2 * theme.spacing(SONNER_ACTIONS.gapUnits),
  marginTop: theme.spacing(SONNER_ACTIONS.marginTopUnits),
});

/**
 * MUI's small contained and outlined buttons; the house `Button` is sized to
 * them here. The shadow needs the button's overflow visible, because a view
 * clips its own shadow otherwise.
 */
export function actionButtonStyle(theme: UiTheme, variant: 'solid' | 'outline'): ViewStyle {
  const paddingVertical = theme.spacing(SONNER_ACTIONS.paddingVerticalUnits);
  return {
    maxWidth: '100%',
    minHeight: SONNER_ACTIONS.fontSize * SONNER_MUI.buttonLineHeight + 2 * paddingVertical,
    paddingVertical,
    paddingHorizontal: theme.spacing(SONNER_ACTIONS.paddingHorizontalUnits),
    ...(variant === 'solid'
      ? { boxShadow: SONNER_MUI.buttonShadow, overflow: 'visible' }
      : { borderColor: alpha(theme.palette.primary.main, SONNER_MUI.buttonOutlineAlpha) }),
  };
}

/** The label as the house `Button` sets its own at `xs`, whose one line would cut a long one. */
export const actionLabelStyle = (theme: UiTheme, variant: 'solid' | 'outline'): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: BUTTON_SIZES.xs.fontSize,
  lineHeight: BUTTON_SIZES.xs.fontSize * BUTTON_LINE_HEIGHT,
  fontWeight: `${BUTTON_FONT_WEIGHT}`,
  ...paintFor(theme, variant, 'primary', buttonPalette(theme, 'primary'), false).label,
});

/** The "+N more" line. On paper, not bare as on the web: bare, it is written over the page's own words. */
export const moreStyle = (theme: UiTheme): ViewStyle => ({
  ...paperStyle(theme),
  padding: theme.spacing(SONNER_MORE.paddingUnits),
  pointerEvents: 'none',
});

export const moreTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', SONNER_MORE.fontSize),
  color: theme.palette.text.secondary,
  textAlign: 'center',
});
