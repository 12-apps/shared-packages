import * as React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import {
  STATUS_MARK_GLYPH_WEIGHT,
  isSignalTone,
  statusMarkGlyphSize,
  statusMarkSize,
} from './StatusMark.metrics';
import type { StatusMarkProps, StatusMarkTone } from './StatusMark.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { flatTint } from '../../../tokens/flat-tint';
import { roleBannerWash, roleWashWord } from '../../../tokens/role-paint';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { markHere, statedWord } from '../../../tokens/words-on-fill';
import type { InlineLevel } from '../../../platform/inline-level';

/** The palette slot of a signal: the native theme names `error` `danger`. */
function slot(theme: UiTheme, tone: StatusMarkTone): UiPaletteColor | undefined {
  if (!isSignalTone(tone)) return undefined;
  return theme.palette[tone === 'error' ? 'danger' : tone];
}

/** The glyph on its soft ground. `inherit` has no surrounding colour to read on native, so it takes the secondary text. */
function ink(theme: UiTheme, tone: StatusMarkTone): string {
  const role = slot(theme, tone);
  return statedWord(theme, role ? roleWashWord(role) : theme.palette.text.secondary, [ground(theme, tone)]);
}

/** The solid dot, in the signal as a mark. */
function dot(theme: UiTheme, tone: StatusMarkTone): string {
  const role = slot(theme, tone);
  return role ? markHere(theme, role) : statedWord(theme, theme.palette.text.secondary);
}

/** The ground of a mark with a glyph: the signal's soft ground, as the web's. */
function ground(theme: UiTheme, tone: StatusMarkTone): string {
  const role = slot(theme, tone);
  if (role) return roleBannerWash(role, 1, flatTint(theme.palette.background.paper, role.main));
  return tone === 'neutral' ? theme.palette.action.hover : 'transparent';
}

/**
 * The native `StatusMark`: a round `View`, the glyph in a `Text` centred in
 * it. With `label` an image with that name; without, hidden from assistive technology.
 */
export const StatusMark: React.FC<StatusMarkProps> = ({ tone, glyph, label, size, style, ...testIdProps }) => {
  const theme = useUiTheme();
  const hasGlyph = glyph !== undefined && glyph !== '';
  const diameter = statusMarkSize(size, glyph);
  const glyphSize = statusMarkGlyphSize(diameter);
  const circle: ViewStyle = {
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: hasGlyph ? ground(theme, tone) : dot(theme, tone),
  };
  return (
    <View
      role={label === undefined ? undefined : 'img'}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      testID={resolveTestId(testIdProps)}
      style={[circle, style]}
    >
      {hasGlyph ? (
        <Text
          aria-hidden
          style={{
            fontSize: glyphSize,
            lineHeight: glyphSize,
            fontWeight: String(STATUS_MARK_GLYPH_WEIGHT) as '700',
            color: ink(theme, tone),
          }}
        >
          {glyph}
        </Text>
      ) : null}
    </View>
  );
};

(StatusMark as InlineLevel).inlineLevel = false;
