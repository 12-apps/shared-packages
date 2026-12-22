import * as React from 'react';

import type { StackComponent, StackProps } from './Stack.types';
import { withDividers } from './with-dividers';
import { Box } from '../Box/Box';

const StackView = React.forwardRef<HTMLDivElement, StackProps>(
  ({ direction = 'column', gap = 0, divider, children, ...rest }, ref) => (
    <Box ref={ref} direction={direction} gap={gap} {...rest}>
      {withDividers(children, divider)}
    </Box>
  ),
);

StackView.displayName = 'Stack';

export const Stack = StackView as StackComponent;
