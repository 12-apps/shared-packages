import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { StackedModal, StackedModalContent, StackedModalProvider } from './index';
import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof StackedModal> = {
  title: 'Feedback/StackedModal/Fill',
  component: StackedModal,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'component:StackedModal'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const title = (
  <Box direction="row" align="center" justify="between" gap={1}>
    <Text weight="semibold" noWrap>Order 12</Text>
    <Text size="sm" noWrap>3 people</Text>
  </Box>
);

const Demo = (args: React.ComponentProps<typeof StackedModal>) => (
  <StackedModalProvider>
    <StackedModal {...args} dataTestId="story-fill">
      <StackedModalContent>
        <Text>Two items and the delivery.</Text>
      </StackedModalContent>
    </StackedModal>
  </StackedModalProvider>
);

/** The title is a row: its far end stands at the bar's edge. */
export const TitleFillsTheBar: Story = {
  args: { open: true, onClose: () => undefined, backLabel: 'Back', navigationTitle: title, fillTitle: true },
  render: Demo,
};

/** The whole screen from 900 by 480 up; a phone held sideways, as wide and not as tall, keeps the panel's own width. */
export const FullFromAWidthAndAHeight: Story = {
  args: {
    open: true, onClose: () => undefined, backLabel: 'Back', navigationTitle: 'Order 12',
    panelWidth: { fullFrom: { widthPx: 900, heightPx: 480 } },
  },
  render: Demo,
};
