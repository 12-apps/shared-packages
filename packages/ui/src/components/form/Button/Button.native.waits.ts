import * as React from 'react';
import { Platform, type GestureResponderEvent, type PressableProps, type PressableStateCallbackType, type StyleProp, type View, type ViewStyle } from 'react-native';

import type { ButtonActivity } from './Button.native.activity';
import { useKeptNode } from '../../../platform/control-press';

/** The part of a browser's element this file uses; React Native's own types have none of it. */
interface Element {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

/** A browser's key event; React Native's types have none of it. */
interface KeyPress {
  key: string;
  target: unknown;
  preventDefault: () => void;
}
interface KeyPage {
  addEventListener: (type: 'keyup', heard: (event: KeyPress) => void, capture: true) => void;
  removeEventListener: KeyPage['addEventListener'];
}

/** What the caller hears of a press from its start on. */
type Heard = Pick<PressableProps, 'onPressIn' | 'onPressOut' | 'onLongPress' | 'onStartShouldSetResponderCapture'>;
type Over = Heard & Keyed & Pick<PressableProps, 'onHoverIn' | 'onHoverOut'>;
type Press = (event: GestureResponderEvent) => void;

/** A browser's own key event on a `Pressable`, which React Native's types leave out. */
interface Keyed {
  onKeyDown?: (event: KeyDown) => void;
}
interface KeyDown {
  nativeEvent: { key: string; repeat?: boolean };
  currentTarget: unknown;
  preventDefault: () => void;
}

/** What a button that waits is given in place of the caller's, as a `disabled` one hears neither. */
const NO_HOVER: Over = { onHoverIn: undefined, onHoverOut: undefined };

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
  /** The press of the button, given only when it is not refused. */
  press: (own: Press) => Press;
}

/** The keys a browser presses a button with. */
const PRESSES = ['Enter', ' '];

/**
 * The keys held on the button, each refused or not, as a browser gives the
 * click of one after the wait that should refuse it: an Enter's at each repeat,
 * a space bar's as it goes up. The rule: a key held through a wait gives nothing
 * more until it is up, wherever the focus goes; one pressed anew after it clicks.
 *
 * What is refused is the key's own default, never a click: one with no key (a
 * screen reader, `element.click()`) is judged by the wait alone, even after a
 * key whose release was never told, as when a dialog of the browser took it.
 */
function useRefusedKeys(waits: boolean, onKeyDown: Keyed['onKeyDown']) {
  const held = React.useRef(new Map<string, boolean>());
  React.useLayoutEffect(() => {
    if (waits) held.current.forEach((_, key, keys) => keys.set(key, true));
  }, [waits]);

  const endsWithRelease = (key: string, button: unknown): void => {
    const { document } = globalThis as unknown as { document: KeyPage };
    // On the page, as the focus may have gone elsewhere by then.
    const keyEnds = (event: KeyPress): void => {
      if (event.key !== key) return;
      document.removeEventListener('keyup', keyEnds, true);
      // The click of a space bar comes after this, and is its default. One released elsewhere may be another button's.
      if (held.current.get(key) && event.target === button) event.preventDefault();
      held.current.delete(key);
    };
    document.addEventListener('keyup', keyEnds, true);
  };

  return (event: KeyDown): void => {
    const { key, repeat } = event.nativeEvent;
    if (PRESSES.includes(key)) {
      const before = held.current.get(key);
      if (before === undefined) endsWithRelease(key, event.currentTarget);
      const refused = waits || Boolean(repeat && before);
      held.current.set(key, refused);
      if (refused) event.preventDefault();
    }
    onKeyDown?.(event);
  };
}

/** A click made by a key, a screen reader or a script counts no clicks: only a pointer's does. */
const byPointer = (event: GestureResponderEvent): boolean => (event.nativeEvent as unknown as { detail: number }).detail > 0;

/**
 * The click of a mouse that went down while the button waited, which the
 * browser gives as it goes up, by then with no wait to refuse it. A finger's is
 * not refused, as a `disabled` button does not refuse it either.
 */
function useRefusedClick(waits: boolean) {
  const refused = React.useRef(false);
  return {
    pointerStarts: ({ nativeEvent }: GestureResponderEvent): void => {
      refused.current = waits && (nativeEvent as { type?: string }).type === 'mousedown';
    },
    press:
      (own: Press): Press =>
      (event) => {
        if (waits || (refused.current && byPointer(event))) return;
        own(event);
      },
  };
}

/**
 * A press is the caller's or nobody's from its start, as with `disabled`: of
 * one begun while the button waits nothing is heard, even if it ends after the
 * wait, and one begun before the wait still gives its release and its long
 * press. Its click has rules of its own: `useRefusedClick`, `useRefusedKeys`.
 *
 * A pointer's start is read where the press is asked for, as react-native-web
 * calls `onPressIn` 50ms later. A key asks for nothing, and calls it at once.
 */
function usePressBegun(waits: boolean, presses: Heard & Keyed): { heard: Heard & Keyed; press: Waits['press'] } {
  const { onPressIn, onPressOut, onLongPress, onStartShouldSetResponderCapture, onKeyDown } = presses;
  const refused = React.useRef(false);
  const click = useRefusedClick(waits);
  const keyDown = useRefusedKeys(waits, onKeyDown);
  const heard: Heard & Keyed = {
    onStartShouldSetResponderCapture: (event) => {
      refused.current = waits;
      click.pointerStarts(event);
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
    // A device has no page to hear a release on.
    onKeyDown: Platform.OS === 'web' ? keyDown : onKeyDown,
  };
  return { heard, press: click.press };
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
  const { heard, press } = usePressBegun(waits, presses);
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = node.current as unknown as Element | null;
    if (waits) element?.setAttribute('aria-disabled', 'true');
    else if (!off) element?.removeAttribute('aria-disabled');
  });
  return {
    styleOf: (own) => (waits ? (state) => [ARROW, own({ ...state, ...AT_REST })] : own),
    over: { ...heard, ...(waits ? NO_HOVER : null), ref, disabled: off && !waits },
    press,
  };
}
