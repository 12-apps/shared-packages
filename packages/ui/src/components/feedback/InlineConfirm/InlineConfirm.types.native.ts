import type { AccessibilityInfo } from 'react-native';

import type { InlineConfirmBaseProps } from './InlineConfirm.base';

export type { InlineConfirmBaseProps } from './InlineConfirm.base';

/**
 * What the native confirmation can hand focus back to: a mounted host view
 * (a `View`, or the native `Button`, whose ref is its `View`). It needs no
 * method of its own: the screen reader's focus is moved with
 * `AccessibilityInfo.sendAccessibilityEvent`, and the keyboard's with its
 * `focus()` where the host has one (react-native-web, a hardware keyboard).
 */
export type InlineConfirmFocusTarget = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

/** The native `InlineConfirm`: the shared contract, with a host view to hand focus back to. */
export interface InlineConfirmProps extends InlineConfirmBaseProps {
  /**
   * Where focus goes back after a cancel, read on the commit that closes the
   * confirmation (or unmounts it). React Native has no "element that had
   * focus" to fall back to, so without it focus stays where the platform puts it.
   */
  returnFocusTo?: () => InlineConfirmFocusTarget | null;
}
