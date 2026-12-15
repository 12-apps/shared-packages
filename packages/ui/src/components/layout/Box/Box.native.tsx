import * as React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { resolveBoxLayout, splitBoxProps, splitScrollLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';
import { useLayoutWidth } from './Box.width.native';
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
});

/**
 * The native `Box`: a `View` with the same resolved numbers the web `Box` puts
 * in `sx`. With `scroll`, the `View` holds a vertical `ScrollView` that takes
 * the layout arranging the children (see `splitScrollLayout`).
 */
export const Box = React.forwardRef<View, BoxProps>(({ children, style, onLayout, ...props }, ref) => {
  const theme = useUiTheme();
  const { layout, rest } = splitBoxProps(props);
  const handleLayout = useLayoutWidth(layout.onWidthChange, onLayout);
  // `area` names a CSS grid cell; Yoga has no grid, so the name is not a style here.
  const { gridArea: _gridArea, ...resolved } = resolveBoxLayout(layout, theme);
  const testID = resolveTestId(layout);

  if (!layout.scroll) {
    return (
      <View ref={ref} style={[resolved, style]} testID={testID} onLayout={handleLayout} {...rest}>
        {children}
      </View>
    );
  }

  const { box, content } = splitScrollLayout(resolved);
  return (
    <View ref={ref} style={[box, style]} testID={testID} onLayout={handleLayout} {...rest}>
      <ScrollView style={styles.fill} contentContainerStyle={[styles.content, content]}
        testID={testID ? `${testID}-viewport` : undefined}>
        {children}
      </ScrollView>
    </View>
  );
});

Box.displayName = 'Box';
