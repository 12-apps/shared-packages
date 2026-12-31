import type { TextStyle, ViewStyle } from 'react-native';

import type { SonnerType, SonnerVariant } from './Sonner.base';
import {
  SONNER,
  SONNER_ACTIONS,
  SONNER_MINIMAL,
  SONNER_MORE,
  SONNER_MUI,
  SONNER_TEXT,
} from './Sonner.metrics';
import type { IconName } from '../../../icons/Icon.types';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { labelOnNotice, type Notice, solidOnNotice, sonnerNotice } from '../../../tokens/notice';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { BUTTON_FONT_WEIGHT, BUTTON_LINE_HEIGHT, BUTTON_SIZES } from '../../form/Button/Button.metrics';

/** The paint, kept apart from the structure: the web's `sx`, on `UiTheme`. */

/** The glyph of a type; the others have none. */
export const SONNER_GLYPH: Partial<Record<SonnerType, IconName>> = { success: 'CheckCircle', error: 'Error', warning: 'Warning', info: 'Info' };

/** The palette role a type's mark is drawn in: the brand's for the spinner, and where there is no mark. */
function roleOf(theme: UiTheme, type: SonnerType | undefined): UiPaletteColor {
  const { success, danger, warning, info, primary } = theme.palette;
  return { success, error: danger, warning, info, loading: primary, default: primary }[type ?? 'default'];
}

/** The toast's colours. */
export const sonnerPaint = (theme: UiTheme, variant: SonnerVariant, type?: SonnerType): Notice =>
  sonnerNotice(theme, variant === 'glass' ? 'opaqueGlass' : variant, roleOf(theme, type));

/** The opaque paper every toast stands on, and the "+N more" line with them. */
const paperStyle = (theme: UiTheme, { ground, edge }: Notice): ViewStyle => ({
  borderRadius: theme.spacing(SONNER.radiusUnits),
  borderWidth: SONNER.borderWidth,
  borderColor: edge,
  backgroundColor: ground,
  boxShadow: SONNER_MUI.shadow,
});

/**
 * `glass` is the paper with its primary hairline, OPAQUE: the web's 0.1 wash is
 * readable only over its blur, a device has no backdrop filter, and a
 * see-through toast is a defect (ADR 0128).
 */
const variantStyle = (theme: UiTheme, variant: SonnerVariant, notice: Notice): ViewStyle =>
  variant === 'minimal'
    ? { backgroundColor: notice.ground, borderLeftWidth: SONNER_MINIMAL.barWidth, borderLeftColor: theme.palette.primary.main }
    : paperStyle(theme, notice);

/** The toast. Across a phone it takes the width it is given; from `sm` it is 356 to 400. */
export const sonnerRootStyle = (theme: UiTheme, variant: SonnerVariant, notice: Notice, compact: boolean): ViewStyle => ({
  ...variantStyle(theme, variant, notice),
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: theme.spacing(SONNER.gapUnits),
  padding: theme.spacing(SONNER.paddingUnits),
  minWidth: compact ? 0 : SONNER.minWidth,
  maxWidth: compact ? '100%' : SONNER.maxWidth,
});

/** A caller's own icon, when it is text. */
export const iconTextStyle = (theme: UiTheme, { inks }: Notice): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: inks.rest.word,
});

export const titleStyle = (theme: UiTheme, { inks }: Notice, important: boolean): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  fontWeight: `${important ? SONNER_TEXT.importantWeight : SONNER_TEXT.titleWeight}`,
  color: inks.rest.word,
});

export const descriptionStyle = (theme: UiTheme, { inks }: Notice): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', SONNER_TEXT.descriptionSize),
  color: inks.rest.quiet,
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
export function actionButtonStyle(theme: UiTheme, variant: 'solid' | 'outline', notice: Notice): ViewStyle {
  const paddingVertical = theme.spacing(SONNER_ACTIONS.paddingVerticalUnits);
  return {
    maxWidth: '100%',
    minHeight: SONNER_ACTIONS.fontSize * SONNER_MUI.buttonLineHeight + 2 * paddingVertical,
    paddingVertical,
    paddingHorizontal: theme.spacing(SONNER_ACTIONS.paddingHorizontalUnits),
    ...(variant === 'solid'
      ? { boxShadow: SONNER_MUI.buttonShadow, overflow: 'visible' }
      : { borderColor: labelOnNotice(theme, theme.palette.primary.main, notice).border }),
  };
}

/** The label as the house `Button` sets its own at `xs`, whose one line would cut a long one. */
export const actionLabelStyle = (theme: UiTheme, variant: 'solid' | 'outline', notice: Notice): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: BUTTON_SIZES.xs.fontSize,
  lineHeight: BUTTON_SIZES.xs.fontSize * BUTTON_LINE_HEIGHT,
  fontWeight: `${BUTTON_FONT_WEIGHT}`,
  color: (variant === 'solid' ? solidOnNotice(theme, theme.palette.primary) : labelOnNotice(theme, theme.palette.primary.main, notice)).ink,
});

/** The "+N more" line. On paper, not bare as on the web: bare, it is written over the page's own words. */
export const moreStyle = (theme: UiTheme): ViewStyle => ({
  ...paperStyle(theme, sonnerPaint(theme, 'default')),
  padding: theme.spacing(SONNER_MORE.paddingUnits),
  pointerEvents: 'none',
});

export const moreTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', SONNER_MORE.fontSize),
  color: sonnerPaint(theme, 'default').inks.rest.quiet,
  textAlign: 'center',
});
