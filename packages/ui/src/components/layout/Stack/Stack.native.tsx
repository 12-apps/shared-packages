import * as React from 'react';
import type { View } from 'react-native';

import type { StackComponent, StackProps } from './Stack.types.native';
import { withDividers } from './with-dividers';
import { Box } from '../Box/Box.native';
import type { RowReadable } from '../Box/row-fill.native';

const StackView = React.forwardRef<View, StackProps>(
  ({ direction = 'column', gap = 0, divider, children, ...rest }, ref) => (
    <Box ref={ref} direction={direction} gap={gap} {...rest}>
      {withDividers(children, divider)}
    </Box>
  ),
);

StackView.displayName = 'Stack';
(StackView as RowReadable).rowReadable = true;

export const Stack = StackView as StackComponent;
