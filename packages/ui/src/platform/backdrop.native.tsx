import * as React from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

export interface BackdropProps {
  /** A press anywhere on it. Left out, the press goes nowhere, and still not to what is covered. */
  onPress?: () => void;
  /** The same press, told where it landed: `locationX` and `locationY` are the backdrop's own. */
  onPressAt?: (event: GestureResponderEvent) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A click that bubbles goes on, out of the `Modal`, to a `Pressable` the overlay was written in. */
const KEEPS_ITS_CLICK =
  Platform.OS === 'web' ? { onClick: (event: { stopPropagation: () => void }) => event.stopPropagation() } : null;

/**
 * THE SURFACE BEHIND AN OVERLAY'S PAPER: it fills its parent and takes every
 * press, and neither a reader nor the keyboard ever stops on it.
 *
 * Not a `Pressable`: that always has a `tabindex`, and react-native-web's focus
 * trap focuses the first element that accepts it, even at -1, so an overlay
 * opened on its hidden backdrop, and Tab came back to it.
 */
export function Backdrop({ onPress, onPressAt, testID, style }: BackdropProps): React.JSX.Element {
  const release = (event: GestureResponderEvent): void => {
    // A browser follows a touch with a click, which would press what the closed overlay covered.
    event.preventDefault();
    onPress?.();
    onPressAt?.(event);
  };
  return (
    <View
      aria-hidden
      testID={testID}
      onStartShouldSetResponder={() => true}
      onResponderRelease={release}
      {...KEEPS_ITS_CLICK}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
