import * as React from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';

import { renderTextChildren } from '../../../platform/text-children';

/**
 * A slot's children as items of the row that holds them, one cell each. A
 * button here asks for the start of its own line, and the cell is what keeps it
 * centred in the bar; a bare word gets the `Text` React Native needs.
 */
export function slotCells(children: React.ReactNode, textStyle: TextStyle): React.ReactNode {
  return React.Children.toArray(renderTextChildren(children, textStyle)).map((child, index) => (
    <View key={React.isValidElement(child) ? child.key : index} style={styles.cell}>
      {child}
    </View>
  ));
}

const styles = StyleSheet.create({
  cell: { flexShrink: 0 },
});
