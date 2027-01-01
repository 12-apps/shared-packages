import * as React from 'react';
import { Text as RNText, type TextStyle, type ViewStyle } from 'react-native';

import { softLineColor } from './soft-line';
import type { HolderType } from '../../platform/holder-type.native';
import { TextSizeContext, useTextDrawnSize } from '../../platform/text-size.native';
import type { UiTheme } from '../../tokens/theme';

/** The least height of a press on words alone, in design px: Android's 48, over iOS's 44. */
const WORDS_TAP_FLOOR = 48;

/** A device draws the line in the soft colour where it can colour one, and has no pointer to darken it under. */
export const softLineStyle = (theme: UiTheme): TextStyle => ({ textDecorationLine: 'underline', textDecorationColor: softLineColor(theme) });

/** Press room above and below one line of words; the equal negative margin keeps what is around it where it was. */
export function wordsTapRoom({ style }: HolderType): ViewStyle {
  const spare = Math.max(0, (WORDS_TAP_FLOOR - (style.lineHeight ?? style.fontSize)) / 2);
  return { paddingVertical: spare, marginVertical: -spare };
}

interface InheritedWordsProps {
  type: HolderType;
  line: TextStyle | undefined;
  children: React.ReactNode;
}

/** Words in the type and ink of what is around the press; an `InlineText` among them nests, and keeps both. */
export function InheritedWords({ type, line, children }: InheritedWordsProps): React.JSX.Element {
  const drawn = useTextDrawnSize(type.style.fontSize, undefined, type.maxFontScale);
  return (
    <TextSizeContext.Provider value={drawn}>
      <RNText style={[type.style, line]} maxFontSizeMultiplier={type.maxFontScale}>
        {children}
      </RNText>
    </TextSizeContext.Provider>
  );
}
