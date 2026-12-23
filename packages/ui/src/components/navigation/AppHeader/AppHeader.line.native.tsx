import * as React from 'react';
import { StyleSheet, Text as RNText, View, type TextStyle } from 'react-native';

import { flatChildren } from '../../../platform/flat-children';
import { plainText } from '../../../platform/text-children';

interface OneLineProps {
  /** What the line holds, in order. */
  parts: React.ReactNode[];
  /** What goes between two parts, a space on each side. */
  separator?: React.ReactNode;
  style: TextStyle;
}

/** One part in the row: its words on a line of their own, and each element in a cell. */
function pieces(part: React.ReactNode, style: TextStyle): React.ReactNode {
  return flatChildren(part).map(({ key, child }) =>
    typeof child === 'string' || typeof child === 'number' ? (
      <RNText key={key} numberOfLines={1} style={[style, styles.words]}>
        {child}
      </RNText>
    ) : (
      <View key={key} style={styles.element}>
        {child}
      </View>
    ),
  );
}

/**
 * One line of text that ends in an ellipsis when the row is short.
 *
 * Words alone flow in one `Text`, so the ellipsis falls where the line runs
 * out. A line that holds an element (a chip, a button) is a row, since a device
 * lays no pressable view inside a `Text`: the words give way before the element
 * does.
 */
export function OneLine({ parts, separator, style }: OneLineProps): React.JSX.Element {
  const words = parts.map(plainText);
  const mark = plainText(separator);
  if (words.every((word) => word !== null) && mark !== null) {
    return (
      <RNText numberOfLines={1} style={[style, styles.words]}>
        {words.map((word, index) => (
          <React.Fragment key={index}>
            {index > 0 ? (
              <>
                {' '}
                <RNText aria-hidden>{mark}</RNText>{' '}
              </>
            ) : null}
            {word}
          </React.Fragment>
        ))}
      </RNText>
    );
  }
  return (
    <View style={styles.row}>
      {parts.map((part, index) => (
        <React.Fragment key={index}>
          {index > 0 ? (
            <View aria-hidden style={styles.separator}>
              {pieces(separator, style)}
            </View>
          ) : null}
          {pieces(part, style)}
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  /** Far more than an element's share, so an element narrows only once the words are gone. */
  words: { flexShrink: 100, minWidth: 0 },
  element: { flexShrink: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0, overflow: 'hidden' },
  /** The width of the space the words have there. */
  separator: { flexShrink: 0, marginHorizontal: 4 },
});
