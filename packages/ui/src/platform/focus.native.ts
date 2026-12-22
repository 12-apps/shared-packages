import { AccessibilityInfo } from 'react-native';

/** A mounted host view (a `View`, a `Pressable`, or a component whose ref is one). */
export type FocusTarget = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

interface FocusOptions {
  /** In a browser, leaves the page where it is, though the target may be outside the window. */
  preventScroll?: boolean;
}

/** A target that can also take the keyboard's focus (react-native-web, a hardware keyboard). */
function hasFocus(target: object): target is { focus: (options?: FocusOptions) => void } {
  return 'focus' in target && typeof target.focus === 'function';
}

/** Moves the keyboard's focus alone, and says nothing to the screen reader. */
export function moveKeyboardFocus(target: object | null | undefined, options?: FocusOptions): void {
  if (target && hasFocus(target)) target.focus(options);
}

/**
 * Moves the keyboard's focus where the host has one, and the screen reader's.
 * react-native-web has no `sendAccessibilityEvent` (its DOM focus is the
 * screen reader's), so the event is sent only where it exists.
 */
export function focusOn(target: FocusTarget | null | undefined, options?: FocusOptions): void {
  if (!target) return;
  moveKeyboardFocus(target, options);
  const send: unknown = AccessibilityInfo.sendAccessibilityEvent;
  if (typeof send === 'function') AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
}
