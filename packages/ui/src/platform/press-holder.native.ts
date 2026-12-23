import * as React from 'react';
import { Platform, type GestureResponderEvent, type PressableProps, type View } from 'react-native';

import { coversPointer, takesNoPress } from './takes-no-press';

/**
 * THE `Pressable` A COMPONENT PUTS ROUND A CHILD IT DOES NOT OWN.
 *
 * `Tooltip`, `HoverCard` and `InteractiveTooltip` each answer a press on a child
 * they are given. What the child is decides what the wrapper may be: a tab stop
 * read as a button, a touch target only, or nothing but the child's place.
 */

/** What such a wrapper reads from its child. */
export interface PressChildProps {
  disabled?: boolean;
  loading?: boolean;
  onClick?: unknown;
  onPress?: unknown;
  onLongPress?: (event: GestureResponderEvent) => void;
  onChange?: unknown;
  onValueChange?: unknown;
  onChangeText?: unknown;
  onComplete?: unknown;
  checked?: unknown;
  defaultChecked?: unknown;
  defaultValue?: unknown;
  accessibilityHint?: string;
  testID?: string;
  'data-testid'?: string;
  role?: PressableProps['role'];
  accessibilityRole?: PressableProps['accessibilityRole'];
  'aria-label'?: string;
  accessibilityLabel?: string;
}

/** A child with a tap of its own keeps it; a tooltip takes its long press. */
export const isPressable = (child: React.ReactElement<PressChildProps>): boolean => {
  const { onClick, onPress, onLongPress } = child.props;
  const reachable = !takesNoPress(child) && !coversPointer(child);
  return reachable && [onClick, onPress, onLongPress].some((handler) => handler !== undefined);
};

/**
 * A child operated in its own right, told by its props, so a control added later
 * or a host's own needs no list: a change handler, or a held value. `value` and
 * `selected` are not read: a `StatCard` or a `Chip` shows one and is no control.
 */
export const operatesItself = (child: React.ReactElement<PressChildProps>): boolean => {
  const { onChange, onValueChange, onChangeText, onComplete, checked, defaultChecked, defaultValue } = child.props;
  const own = [onChange, onValueChange, onChangeText, onComplete, checked, defaultChecked, defaultValue];
  return !takesNoPress(child) && own.some((prop) => prop !== undefined);
};

/**
 * Around such a child the wrapper is neither a tab stop nor one accessibility
 * element, which on a device would cover the control inside it. It keeps the
 * tap and the long press.
 */
export function asNoStop(): PressableProps {
  if (Platform.OS !== 'web') return { accessible: false, focusable: false };
  return { accessible: false, tabIndex: null as unknown as undefined };
}

/**
 * The wrapper while it only holds the child's place: no press of its own, no tab
 * stop, nothing read. `disabled` is what keeps it from claiming a touch, so the
 * pressable around it keeps its tap and its long press.
 */
export function placeOnly(): PressableProps {
  if (Platform.OS !== 'web') return { accessible: false, focusable: false, disabled: true };
  // `null`, so react-native-web writes no `tabindex` at all.
  return { accessible: false, disabled: true, tabIndex: null as unknown as undefined, style: { cursor: 'auto' } };
}

/**
 * react-native-web also marks a disabled wrapper `aria-disabled`, which a screen
 * reader takes to cover the child inside it, and no prop says otherwise: the
 * attribute comes off the element itself.
 */
export function useUnmarkedOnWeb(node: View | null, placing: boolean): void {
  React.useLayoutEffect(() => {
    if (placing && Platform.OS === 'web') (node as unknown as { removeAttribute(name: string): void } | null)?.removeAttribute('aria-disabled');
  });
}
