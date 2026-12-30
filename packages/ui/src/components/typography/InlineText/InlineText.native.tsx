import * as React from 'react';
import { Text as RNText, type TextStyle } from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { LinkSizeContext, TextSizeContext, useTextDrawnSize, type TextDrawnSize } from '../../../platform/text-size.native';
import { inLine, useWordsAround } from '../../../platform/words-around';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text, textStyle } from '../Text/Text.native';
import type { InlineTextProps } from './InlineText.types.native';

/** Only what is given is written: React Native nests the colour and the font of the text around by itself. */
function useGiven({ color, size, weight }: InlineTextProps, around: TextDrawnSize): TextStyle {
  const own = textStyle(useUiTheme(), {
    variant: 'body',
    color: color ?? 'neutral',
    size: size ?? around.fontSize,
    weight: weight ?? 'normal',
    italic: false,
    underline: false,
    strikethrough: false,
  });
  return {
    ...(color === undefined ? null : { color: own.color }),
    ...(size === undefined ? null : { fontSize: own.fontSize, lineHeight: own.lineHeight }),
    ...(weight === undefined ? null : { fontWeight: own.fontWeight }),
  };
}

function Nested({ around, ...props }: InlineTextProps & { around: TextDrawnSize }): React.JSX.Element {
  const given = useGiven(props, around);
  const drawn = useTextDrawnSize(given.fontSize ?? around.fontSize, undefined, around.maxFontScale);
  return (
    <TextSizeContext.Provider value={drawn}>
      <RNText style={given} testID={resolveTestId(props)}>
        {props.children}
      </RNText>
    </TextSizeContext.Provider>
  );
}

/**
 * Words that look like the text around them, but for what is given. Outside
 * any `Text` and any text `Link` nothing is handed down, so they are drawn as
 * a `Text` of their own rather than in React Native's bare default. Of a box
 * around they take the colour and the ink, not its side or its breaks.
 */
export function InlineText(props: InlineTextProps): React.JSX.Element {
  const link = React.useContext(LinkSizeContext);
  const around = React.useContext(TextSizeContext) ?? link;
  const words = useWordsAround();
  return around === null ? inLine(words, <Text {...props} />) : <Nested around={around} {...props} />;
}

(InlineText as InlineLevel).inlineLevel = true;
