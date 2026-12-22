import type { Insets, TextStyle, ViewStyle } from 'react-native';

import { SETTING_CARD, SETTING_GROUP_INACTIVE_OPACITY, SETTING_HINT_GLYPH_TOP, SETTING_SPACE } from './SettingCard.metrics';
import { resolveFieldEdgeOnAll } from '../../../tokens/field-edge.core';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { SwitchInternals } from '../../form/Switch/Switch.internal.native';
import { TRACK_RADIUS, geometryOf } from '../../form/Switch/Switch.metrics';
import { CARD_BORDER_WIDTH, CARD_RADIUS_UNITS } from '../Card/Card.metrics';

/** What the native settings paint, off the numbers and the palette `SettingCard.styles.ts` paints with. */

/** The card surface: the outlined `Card`'s hairline and medium radius. */
export const surfaceLook = (theme: UiTheme): ViewStyle => ({
  gap: theme.spacing(SETTING_SPACE.cardGap),
  padding: theme.spacing(SETTING_SPACE.cardPadding),
  backgroundColor: theme.palette.background.paper,
  borderWidth: CARD_BORDER_WIDTH,
  borderColor: theme.palette.divider,
  borderRadius: theme.spacing(CARD_RADIUS_UNITS.lg),
});

/** A `row` toggle: the card's content with none of its surface. */
export const flatLook = (theme: UiTheme): ViewStyle => ({
  gap: theme.spacing(SETTING_SPACE.rowGap),
  paddingVertical: theme.spacing(SETTING_SPACE.rowPaddingY),
});

export const headerLook: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: SETTING_CARD.iconGap };

/** The title and what stands beside it, which drops under it when there is no room. */
export const titleRowLook = (theme: UiTheme): ViewStyle => ({
  flex: 1,
  flexDirection: 'row',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: theme.spacing(SETTING_SPACE.titleGap),
});

export const controlLook = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(SETTING_SPACE.controlGap),
});

/** The title's box, which wraps rather than pushing the switch out. */
export const titleBoxLook: ViewStyle = { flexShrink: 1, minWidth: 0 };

export const titleLook = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'subtitle1'),
  fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
  color: theme.palette.text.primary,
});

/** How far above and below a target of this height a touch still counts: up to the family's 40 px floor. */
const tapSlop = (height: number): Insets => {
  const reach = Math.max(0, (SETTING_CARD.infoTapTarget - height) / 2);
  return { top: reach, bottom: reach };
};

/** A group flips from its title and its switch alone, one line high each: their press areas reach the floor. */
export const titleSlop = (theme: UiTheme): Insets => tapSlop(muiTypeStyle(theme, 'subtitle1').lineHeight);
export const SWITCH_SLOP: Insets = tapSlop(geometryOf('md').height);

export const descriptionLook = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.secondary,
});

export const errorLook = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.danger.main,
});

/** The inactive group's hint: a glyph and the sentence, whose later lines wrap under the text. */
export const hintLook = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: theme.spacing(SETTING_SPACE.hintGap),
});

export const hintGlyphLook: ViewStyle = { flexShrink: 0, marginTop: SETTING_HINT_GLYPH_TOP };

export const hintTextLook = (theme: UiTheme): TextStyle => ({ ...descriptionLook(theme), flex: 1, minWidth: 0 });

/** A group's dependent rows: indented under the main switch, with a rule down their left edge. */
export const dependentsLook = (theme: UiTheme, active: boolean): ViewStyle => ({
  marginLeft: SETTING_CARD.groupIndent / 2,
  paddingLeft: SETTING_CARD.groupIndent / 2,
  borderLeftWidth: SETTING_CARD.groupRuleWidth,
  borderLeftColor: theme.palette.divider,
  opacity: active ? 1 : SETTING_GROUP_INACTIVE_OPACITY,
});

/**
 * What a setting changes on the `Switch` it draws, as the web's
 * `settingSwitchStyles` does: a resting track at 3:1 on both grounds a setting
 * sits on, and an ink ring round the track while the keyboard is on it.
 */
export function settingSwitchInternals(theme: UiTheme, focused: boolean): SwitchInternals {
  const { divider, background, text } = theme.palette;
  return {
    restingTrack: resolveFieldEdgeOnAll(divider, [background.paper, background.default]),
    ...(focused
      ? {
          controlStyle: {
            borderRadius: TRACK_RADIUS.default(geometryOf('md').height),
            outlineStyle: 'solid',
            outlineWidth: SETTING_CARD.switchFocusRingWidth,
            outlineOffset: SETTING_CARD.switchFocusRingOffset,
            outlineColor: text.primary,
          },
        }
      : {}),
  };
}
