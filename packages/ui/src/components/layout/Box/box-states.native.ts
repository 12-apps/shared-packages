import { Platform, StyleSheet } from 'react-native';

import { BOX_INERT_OPACITY, type BoxBaseProps } from './Box.base';
import type { NativeBoxLayout } from './box-layout';

const styles = StyleSheet.create({
  // `inert`: no text selection and no touch inside; dimmed to MUI's disabled opacity unless the box sets its own.
  inert: { userSelect: 'none', pointerEvents: 'none' },
  inertDim: { opacity: BOX_INERT_OPACITY },
});

/**
 * What an `inert` box tells assistive technology: it is disabled, and what it
 * holds is out of the screen reader's reach, as the web's `inert` takes it out
 * of the accessibility tree: `importantForAccessibility` on Android
 * (TalkBack), `accessibilityElementsHidden` on iOS (VoiceOver).
 */
const INERT_A11Y = {
  accessibilityState: { disabled: true },
  'aria-disabled': true,
  'aria-hidden': true, // react-native-web reads neither prop below
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

/**
 * What a `focusable` box carries: `tabIndex={-1}`, focusable from code and
 * never a Tab stop (react-native-web writes it to the DOM; React Native reads
 * it on Android). Not `accessible`: on iOS that makes the box one VoiceOver
 * element and hides the controls inside it (a "Ver planos" button under the
 * message). A `View` draws no focus ring, so there is none to drop.
 */
const FOCUS_TARGET = { tabIndex: -1 } as const;

/** `hidden`, the box's or its `below`'s: out of the layout, as the web's `display: none`. */
export const HIDDEN = { display: 'none' } as const;

/** A hidden box is out of the screen reader's reach on both platforms, whatever its style does there. */
const HIDDEN_A11Y = {
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

export const hiddenA11y = (hidden: boolean) => (hidden ? HIDDEN_A11Y : {});

/**
 * `pressLayer`: a view of its own on a device, which draws none for a box that only lays out and lands
 * a touch on no other. react-native-web keeps every box, and takes no such prop.
 */
export const keptView = (pressLayer: boolean | undefined): { collapsable?: false } =>
  pressLayer === true && Platform.OS !== 'web' ? { collapsable: false } : {};

/** An `inert` box as props of a `View`: what assistive technology is told, and the touches it takes away. */
export const inertState = (inert: boolean | undefined) => (inert ? { a11y: INERT_A11Y, style: styles.inert } : { a11y: {}, style: null });

/** The accessibility, focus and look an `inert` or `focusable` box carries (its own `opacity` wins over the dim), and a box `below` hides. */
export function boxStates(layout: BoxBaseProps, hidden: boolean, resolved: NativeBoxLayout) {
  const inert = inertState(layout.inert);
  const dimmed = layout.inert === true && resolved.opacity === undefined;
  return {
    a11y: { ...inert.a11y, ...(layout.focusable ? FOCUS_TARGET : {}) },
    extraStyle: [inert.style, dimmed ? styles.inertDim : null, hidden ? HIDDEN : null],
  };
}
