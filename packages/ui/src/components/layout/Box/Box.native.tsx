import * as React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BOX_INERT_OPACITY } from './Box.base';
import { resolveBoxLayout, splitBoxProps, splitScrollLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

// The scroller fills the box, and its content is at least the box's height, as
// the web's single scrolling element lays its children out against its own. Its
// basis is its content (`auto`), so a box with no height of its own is as tall
// as what it holds, as on the web; `minHeight: 0` lets a bounded box shrink it
// below that, and the content scrolls.
const styles = StyleSheet.create({
  fill: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 0 },
  content: { flexGrow: 1 },
  // `inert`: the web's look (MUI's disabled opacity, no text selection), and nothing inside takes a touch.
  inert: { opacity: BOX_INERT_OPACITY, userSelect: 'none', pointerEvents: 'none' },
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

/**
 * The native `Box`: a `View` with the same resolved numbers the web `Box` puts
 * in `sx`. With `scroll`, the `View` holds a vertical `ScrollView` that takes
 * the layout arranging the children (see `splitScrollLayout`).
 */
export const Box = React.forwardRef<View, BoxProps>(({ children, style, ...props }, ref) => {
  const theme = useUiTheme();
  const { layout, rest } = splitBoxProps(props);
  // `area` names a CSS grid cell; Yoga has no grid, so the name is not a style here.
  const { gridArea: _gridArea, ...resolved } = resolveBoxLayout(layout, theme);
  const testID = resolveTestId(layout);
  const inert = layout.inert ? INERT_A11Y : {};
  const inertStyle = layout.inert ? styles.inert : null;
  const focusTarget = layout.focusable ? FOCUS_TARGET : {};

  if (!layout.scroll) {
    return (
      <View ref={ref} style={[resolved, inertStyle, style]} testID={testID} {...inert} {...focusTarget} {...rest}>
        {children}
      </View>
    );
  }

  const { box, content } = splitScrollLayout(resolved);
  return (
    <View ref={ref} style={[box, inertStyle, style]} testID={testID} {...inert} {...focusTarget} {...rest}>
      <ScrollView style={styles.fill} contentContainerStyle={[styles.content, content]}
        testID={testID ? `${testID}-viewport` : undefined}>
        {children}
      </ScrollView>
    </View>
  );
});

Box.displayName = 'Box';
