import * as React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import {
  STATUS_MARK_GLYPH_WEIGHT,
  STATUS_MARK_SOFT_OPACITY,
  isSignalTone,
  statusMarkGlyphSize,
  statusMarkSize,
} from './StatusMark.metrics';
import type { StatusMarkProps, StatusMarkTone } from './StatusMark.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

/** The palette slot of a signal: the native theme names `error` `danger`. */
function slot(theme: UiTheme, tone: StatusMarkTone): UiPaletteColor | undefined {
  if (!isSignalTone(tone)) return undefined;
  return theme.palette[tone === 'error' ? 'danger' : tone];
}

/** The ink. `inherit` has no surrounding colour to read on native, so it takes the secondary text. */
function ink(theme: UiTheme, tone: StatusMarkTone): string {
  return slot(theme, tone)?.main ?? theme.palette.text.secondary;
}

/** The ground of a mark with a glyph: the signal as declared, blended over the paper, as the web's `softSignal`. */
function ground(theme: UiTheme, tone: StatusMarkTone): string {
  const signal = slot(theme, tone);
  if (signal !== undefined) return blend(theme.palette.background.paper, tintOf(signal), STATUS_MARK_SOFT_OPACITY);
  return tone === 'neutral' ? theme.palette.action.hover : 'transparent';
}

/**
 * The native `StatusMark`: a round `View`, the glyph in a `Text` centred in
 * it. With `label` an image with that name; without, hidden from assistive technology.
 */
export const StatusMark: React.FC<StatusMarkProps> = ({ tone, glyph, label, size, style, ...testIdProps }) => {
  const around = useUiTheme();
  const page = usePageTheme();
  const hasGlyph = glyph !== undefined && glyph !== '';
  // A signal's soft ground is opaque, so its glyph reads on that and not on what is around the mark.
  const theme = hasGlyph && isSignalTone(tone) ? page : around;
  const diameter = statusMarkSize(size, glyph);
  const glyphSize = statusMarkGlyphSize(diameter);
  const circle: ViewStyle = {
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: hasGlyph ? ground(theme, tone) : ink(theme, tone),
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
