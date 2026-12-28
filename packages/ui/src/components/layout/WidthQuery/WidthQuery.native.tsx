import * as React from 'react';
import { View } from 'react-native';

import type { WidthQueryProps } from './WidthQuery.types.native';
import { useMeasure } from './useMeasure.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The native `WidthQuery`: a `View` that reads its own width from `onLayout`
 * (`useMeasure`) and draws its children with it. Before the first layout the
 * width is `null`; the children draw their narrow layout then, and the box
 * redraws once it is measured.
 */
export const WidthQuery: React.FC<WidthQueryProps> = ({ children, ...testIdProps }) => {
  const { measureProps, width } = useMeasure<View>();
  return (
    <View {...measureProps} testID={resolveTestId(testIdProps)}>
      {children(width)}
    </View>
  );
};

(WidthQuery as InlineLevel).inlineLevel = false;
