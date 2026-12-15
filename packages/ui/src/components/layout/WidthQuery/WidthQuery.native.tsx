import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import type { WidthQueryProps } from './WidthQuery.types.native';
import { resolveTestId } from '../../../platform/test-id';

/**
 * The native `WidthQuery`: a `View` that reads its own width from `onLayout`
 * and draws its children with it. Before the first layout the width is
 * `null`; the children draw their narrow layout then, and the box redraws
 * once it is measured.
 */
export const WidthQuery: React.FC<WidthQueryProps> = ({ children, ...testIdProps }) => {
  const [width, setWidth] = React.useState<number | null>(null);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
  return (
    <View onLayout={onLayout} testID={resolveTestId(testIdProps)}>
      {children(width)}
    </View>
  );
};
