import * as React from 'react';
import { Platform, type PressableProps, type View, type ViewStyle } from 'react-native';

import type { ButtonActivity } from './Button.native.activity';
import { useKeptNode } from '../../../platform/control-press';

/** The part of a browser's element this file uses; React Native's own types have none of it. */
interface Element {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

type Presses = Pick<PressableProps, 'onPress' | 'onPressIn' | 'onLongPress'>;

/** What a button that waits is given in place of the caller's: it hears no press, by pointer or by key. */
const NO_PRESS: Presses = {
  onPress: undefined,
  onPressIn: undefined,
  onLongPress: undefined,
};

/** An enabled `Pressable` has the hand. React Native's types know no `default`. */
const ARROW = { cursor: 'default' } as unknown as ViewStyle;

interface Waits {
  ref: React.RefCallback<View>;
  disabled: boolean;
  /** Under the button's own style. */
  under: ViewStyle | undefined;
  /** Over the caller's props. */
  over: Presses | undefined;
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
export function useWaits(activity: ButtonActivity, also: React.Ref<View>): Waits {
  const node = React.useRef<View | null>(null);
  const ref = useKeptNode(node, also);
  const off = activity !== 'idle';
  const waits = off && activity !== 'disabled' && Platform.OS === 'web';
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = node.current as unknown as Element | null;
    if (waits) element?.setAttribute('aria-disabled', 'true');
    else if (!off) element?.removeAttribute('aria-disabled');
  });
  return { ref, disabled: off && !waits, under: waits ? ARROW : undefined, over: waits ? NO_PRESS : undefined };
}
