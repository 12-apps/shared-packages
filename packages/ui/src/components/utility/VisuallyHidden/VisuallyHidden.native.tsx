import * as React from 'react';
import { Text, type TextStyle } from 'react-native';

import type { VisuallyHiddenProps } from './VisuallyHidden.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * One point, out of the flow, its ink transparent: still in the accessibility
 * tree. Not `opacity: 0`, which iOS reads as hidden and skips.
 */
export const VISUALLY_HIDDEN_NATIVE_STYLE: TextStyle = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  color: 'transparent',
};

/**
 * Text a screen reader hears and the screen does not draw. A `Text`, so it is
 * placed in a `Box` or `View`, never inside another `Text` (a nested text run
 * takes no position of its own).
 */
export const VisuallyHidden: React.FC<VisuallyHiddenProps> = ({ children, nativeID, ...testIdProps }) => (
  <Text nativeID={nativeID} testID={resolveTestId(testIdProps)} style={VISUALLY_HIDDEN_NATIVE_STYLE}>
    {children}
  </Text>
);

(VisuallyHidden as InlineLevel).inlineLevel = true;
