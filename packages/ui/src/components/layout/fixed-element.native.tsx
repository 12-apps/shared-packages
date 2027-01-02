import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { applyBelow } from './Box/box-below';
import { useContainerWidths } from './Box/box-container.native';
import { hangStyle } from './Box/box-hang';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from './Box/box-layout';
import { useMaxHeight } from './Box/box-max-height.native';
import { cornerStyle, elevationOf, remGapStyle } from './Box/Box.native';
import { BOX_INERT_OPACITY, type BoxBaseProps } from './Box/Box.base';
import type { BoxGroupProps } from './Box/box-group-props';
import type { WithCorner } from './Box/Box.types.native';
import { resolveTestId } from '../../platform/test-id';
import { useUiTheme } from '../../provider/use-ui-theme.native';

/**
 * The `Box` props a native control cannot honour: a `Pressable`, a
 * `TextInput` and an `Image` lay out no grid of cells, hold no scroller and
 * are no container. Nor do they take a `Box`'s `flow` and `plain`, or what a
 * box says of the pointer and of its children as a group. Put a `Box` around
 * or inside it for those.
 */
export type BoxOnlyProps = 'columns' | 'rows' | 'autoRows' | 'container' | 'scroll' | 'flow' | 'plain' | keyof BoxGroupProps;

/** The `aria-*` React Native reads on a device; every other one is the browser's alone. */
const DEVICE_ARIA = new Set([
  'aria-label', 'aria-labelledby', 'aria-busy', 'aria-checked', 'aria-disabled', 'aria-expanded', 'aria-selected',
  'aria-valuemax', 'aria-valuemin', 'aria-valuenow', 'aria-valuetext', 'aria-hidden', 'aria-modal', 'aria-live',
]);

const webOnly = (key: string): boolean => key.startsWith('data-') || (key.startsWith('aria-') && !DEVICE_ARIA.has(key));

/**
 * The caller's props without the attributes only a browser reads (`data-*`,
 * `aria-haspopup`, `aria-pressed`…). TypeScript lets any hyphenated attribute
 * through in JSX, so a shared screen's reach here untyped. react-native-web
 * is a browser, so there they stay.
 */
export function deviceProps<P extends object>(props: P, os: typeof Platform.OS = Platform.OS): P {
  if (os === 'web') return props;
  return Object.fromEntries(Object.entries(props).filter(([key]) => !webOnly(key))) as P;
}

const styles = StyleSheet.create({
  inert: { userSelect: 'none', pointerEvents: 'none' },
  // Dimmed only when the element sets no `opacity` of its own, as an inert native `Box`.
  inertDim: { opacity: BOX_INERT_OPACITY },
  hidden: { display: 'none' },
});

/** What an `inert` element tells assistive technology, as an `inert` native `Box` does. */
const INERT = {
  'aria-disabled': true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

/** The element's neutral props as a native element's own: its style, its test id and its states; `rest` is everything else. */
export function useFixedElement<P extends WithCorner<BoxBaseProps>>(props: P) {
  const theme = useUiTheme();
  const { props: own, hidden } = applyBelow(props as P & BoxBaseProps, useContainerWidths());
  const { layout, rest } = splitBoxProps(own);
  const cap = useMaxHeight(layout.maxHeight, layout.minHeight);
  const resolved = { ...nativeBoxLayout(resolveBoxLayout(layout, theme)), ...remGapStyle(layout.gap), ...hangStyle(layout.hang) };
  const style: StyleProp<ViewStyle> = [
    resolved,
    cap,
    elevationOf(layout.androidElevation),
    cornerStyle(layout.radius, theme),
    layout.inert ? styles.inert : null,
    layout.inert && resolved.opacity === undefined ? styles.inertDim : null,
    hidden ? styles.hidden : null,
  ];
  return {
    style,
    rest,
    inert: layout.inert === true,
    common: {
      testID: resolveTestId(layout),
      ...(layout.focusable ? { tabIndex: -1 as const } : {}),
      ...(layout.inert ? INERT : {}),
    },
  };
}
