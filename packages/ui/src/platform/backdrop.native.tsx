import * as React from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

export interface BackdropProps {
  /** A press anywhere on it. Left out, the press goes nowhere, and still not to what is covered. */
  onPress?: () => void;
  /** The same press, told where on the backdrop it landed. */
  onPressAt?: (event: GestureResponderEvent, at: { x: number; y: number }) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * For the paper of an overlay: a click that bubbles goes on, out of the `Modal`,
 * to a `Pressable` the overlay was written in.
 */
export const KEEPS_ITS_CLICK =
  Platform.OS === 'web' ? { onClick: (event: { stopPropagation: () => void }) => event.stopPropagation() } : null;

/** A click as a browser gives it: the native types know no element. */
type BrowserClick = GestureResponderEvent & {
  clientX: number;
  clientY: number;
  currentTarget: { getBoundingClientRect: () => { left: number; top: number } };
};

type Answer = (event: GestureResponderEvent, at: { x: number; y: number }) => void;

/**
 * The backdrop's press. In a browser react-native-web takes the first mouse
 * press after a touch for the touch's own echo and tells no responder of it, so
 * the click answers a press that no release did. Only one that began here: a
 * finger that opened the overlay leaves its click on the backdrop too.
 */
function useWholePress(answer: Answer): object {
  const unanswered = React.useRef(false);
  const onResponderRelease = (event: GestureResponderEvent): void => {
    // A browser follows a touch with a click, which would press what the closed overlay covered.
    event.preventDefault();
    unanswered.current = false;
    answer(event, { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY });
  };
  if (Platform.OS !== 'web') return { onResponderRelease };
  return {
    onResponderRelease,
    onPointerDown: () => {
      unanswered.current = true;
    },
    onClick: (event: BrowserClick) => {
      event.stopPropagation();
      if (!unanswered.current) return;
      unanswered.current = false;
      const { left, top } = event.currentTarget.getBoundingClientRect();
      answer(event, { x: event.clientX - left, y: event.clientY - top });
    },
  };
}

/**
 * THE SURFACE BEHIND AN OVERLAY'S PAPER: it fills its parent and takes every
 * press, and neither a reader nor the keyboard ever stops on it.
 *
 * Not a `Pressable`: that always has a `tabindex`, and react-native-web's focus
 * trap focuses the first element that accepts it, even at -1, so an overlay
 * opened on its hidden backdrop, and Tab came back to it.
 */
export function Backdrop({ onPress, onPressAt, testID, style }: BackdropProps): React.JSX.Element {
  const press = useWholePress((event, at) => {
    onPress?.();
    onPressAt?.(event, at);
  });
  return (
    <View
      aria-hidden
      testID={testID}
      onStartShouldSetResponder={() => true}
      {...press}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
