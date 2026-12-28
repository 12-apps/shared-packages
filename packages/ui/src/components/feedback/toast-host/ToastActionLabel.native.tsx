import * as React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';

/** The words of a button in a toast: centred, and a label longer than its room wraps, never cut. */
export function ToastActionLabel({ style, children }: { style: TextStyle; children: string }): React.JSX.Element {
  return <Text style={[style, styles.label]}>{children}</Text>;
}

const styles = StyleSheet.create({
  // A device shrinks no text in a row unless told to, and one not shrunk runs out of the button.
  // The button centres it, so without `maxWidth` one word longer than the room is as wide as it is long.
  label: { flexShrink: 1, minWidth: 0, maxWidth: '100%', textAlign: 'center' },
});
