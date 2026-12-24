import * as React from 'react';
import { Platform, type PressableProps, type PressableStateCallbackType, type StyleProp, type View, type ViewStyle } from 'react-native';

import type { ButtonActivity } from './Button.native.activity';
import { useKeptNode } from '../../../platform/control-press';

/** The part of a browser's element this file uses; React Native's own types have none of it. */
interface Element {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

/** What the caller hears of a press from its start on. */
type Heard = Pick<PressableProps, 'onPressIn' | 'onPressOut' | 'onLongPress' | 'onStartShouldSetResponderCapture'>;
type Over = Heard & Pick<PressableProps, 'onPress' | 'onHoverIn' | 'onHoverOut'>;

/**
 * What a button that waits is given in place of the caller's, as a `disabled`
 * one hears neither. The press is a function that does nothing: with none,
 * react-native-web gives a quick press neither its start nor its release.
 */
const NO_PRESS: Over = { onPress: () => undefined, onHoverIn: undefined, onHoverOut: undefined };

/** An enabled `Pressable` has the hand. React Native's types know no `default`. */
const ARROW = { cursor: 'default' } as unknown as ViewStyle;

/** How a button that waits draws itself: in a browser it is pressed and hovered like any other. */
const AT_REST = { pressed: false, hovered: false };

type StyleOf = (state: PressableStateCallbackType) => StyleProp<ViewStyle>;

interface Waits {
  /** The button's own style, with the arrow under it and at rest while it waits. */
  styleOf: (own: StyleOf) => StyleOf;
  /** Over the caller's props. */
  over: Over & { ref: React.RefCallback<View>; disabled: boolean };
}

/**
 * A press is the caller's or nobody's from its start, as with `disabled`: one
 * begun while the button waits is not heard, even if it ends after the wait,
 * and one begun before the wait still gives its release and its long press.
 *
 * A pointer's start is read where the press is asked for, as react-native-web
 * calls `onPressIn` 50ms later. A key asks for nothing, and calls it at once.
 */
function usePressBegun(waits: boolean, { onPressIn, onPressOut, onLongPress, onStartShouldSetResponderCapture }: Heard): Heard {
  const refused = React.useRef(false);
  return {
    onStartShouldSetResponderCapture: (event) => {
      refused.current = waits;
      return onStartShouldSetResponderCapture?.(event) ?? false;
    },
    onPressIn: (event) => {
      if ('key' in event.nativeEvent) refused.current = waits;
      if (!refused.current) onPressIn?.(event);
    },
    onPressOut: (event) => {
      if (!refused.current) onPressOut?.(event);
    },
    // Only with one of the caller's: `Pressable` drops the click after a long press.
    onLongPress: onLongPress
      ? (event) => {
          if (!refused.current) onLongPress(event);
        }
      : undefined,
  };
}

/**
 * How the button is off. In a browser one that waits (`progress`, `loading`,
 * held by its form) is not `disabled`, which would drop the focus to the page:
 * it refuses each press and is `aria-disabled` alone, as the web's is. On a
 * device it is `disabled`, which is where a screen reader learns it.
 *
 * react-native-web's `Pressable` writes `aria-disabled` from its own `disabled`
 * over the one it is given, and marks a `<button>` with a true one `disabled`
 * too, so the attribute goes on the element itself. It is written after every
 * render, as the element may be a new one.
 */
export function useWaits(activity: ButtonActivity, also: React.Ref<View>, presses: Heard): Waits {
  const node = React.useRef<View | null>(null);
  const ref = useKeptNode(node, also);
  const off = activity !== 'idle';
  const waits = off && activity !== 'disabled' && Platform.OS === 'web';
  const heard = usePressBegun(waits, presses);
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = node.current as unknown as Element | null;
    if (waits) element?.setAttribute('aria-disabled', 'true');
    else if (!off) element?.removeAttribute('aria-disabled');
  });
  return {
    styleOf: (own) => (waits ? (state) => [ARROW, own({ ...state, ...AT_REST })] : own),
    over: { ...heard, ...(waits ? NO_PRESS : null), ref, disabled: off && !waits },
  };
}
