import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { StackedModal, StackedModalContent, StackedModalProvider } from './index';
import { Button } from '../../form/Button/Button';
import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof StackedModal> = {
  title: 'Feedback/StackedModal/Gutter',
  component: StackedModal,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'component:StackedModal'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** One narrow inset for the bar and the content, which fills the panel: its own foot stands at the bottom edge. */
export const OneGutter: Story = {
  args: { open: true, onClose: () => undefined, backLabel: 'Back', navigationTitle: 'Order 12', gutter: 0.75, fillContent: true },
  render: (args) => (
    <StackedModalProvider>
      <StackedModal {...args} dataTestId="story-gutter">
        <StackedModalContent>
          <Box display="flex" flexDirection="column" justifyContent="space-between" minHeight="100%">
            <Text>Two items and the delivery.</Text>
            <Button fullWidth>Send the order</Button>
          </Box>
        </StackedModalContent>
      </StackedModal>
    </StackedModalProvider>
  ),
};
