import * as React from 'react';
import { Text as RNText, type TextStyle } from 'react-native';

import { HolderTypeContext } from '../../../platform/holder-type.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { LinkSizeContext, TextSizeContext, useTextDrawnSize, type TextDrawnSize } from '../../../platform/text-size.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { textStyle } from '../Text/Text.native';
import { Text } from './InlineText.text.native';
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

function Nested({ around, box, ...props }: InlineTextProps & { around: TextDrawnSize; box?: TextStyle }): React.JSX.Element {
  const given = useGiven(props, around);
  const drawn = useTextDrawnSize(given.fontSize ?? around.fontSize, undefined, around.maxFontScale);
  const cap = box && Number.isFinite(around.maxFontScale) ? around.maxFontScale : undefined;
  return (
    <TextSizeContext.Provider value={drawn}>
      <RNText style={box ? [box, given] : given} maxFontSizeMultiplier={cap} testID={resolveTestId(props)}>
        {props.children}
      </RNText>
    </TextSizeContext.Provider>
  );
}

/**
 * Words that look like the text around them, but for what is given. A `Text`
 * or a text `Link` around hands its look down by React Native's own nesting;
 * a table's cell, a box, tells its type (`HolderTypeContext`). Outside all of
 * them nothing is handed down, so they are drawn as a `Text` of their own
 * rather than in React Native's bare default.
 */
export function InlineText(props: InlineTextProps): React.JSX.Element {
  const link = React.useContext(LinkSizeContext);
  const text = React.useContext(TextSizeContext) ?? link;
  const holder = React.useContext(HolderTypeContext);
  if (text !== null) return <Nested around={text} {...props} />;
  if (holder === null) return <Text {...props} />;
  const around = { fontSize: holder.style.fontSize, maxFontScale: holder.maxFontScale ?? Infinity };
  return <Nested around={around} box={holder.style} {...props} />;
}

(InlineText as InlineLevel).inlineLevel = true;
