import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxLink } from './BoxLink';
import { RecordingRouter } from '../../navigation/Link/Link.stories.fixture';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxLink> = {
  title: 'Layout/BoxLink',
  component: BoxLink,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** With no props but its address it is the browser's own link; the text inside writes its own ink, under the browser's blue line. */
export const NoLookOfItsOwn: Story = {
  render: () => (
    <BoxLink href="#help">
      <Text>Help</Text>
    </BoxLink>
  ),
};

/** The look is the caller's, by `Box`'s props: a row and a card that are links. */
export const DrawnByTheBoxProps: Story = {
  render: () => (
    <RecordingRouter>
      <Box gap={1}>
        <BoxLink to="/orders/7" direction="row" gap={2} px={2} py={1} radius="md" bordered bg="paper" focusRing={{ width: 2 }}>
          <Text weight="bold">Order 7</Text>
          <Text>Table 4</Text>
        </BoxLink>
        <BoxLink to={{ search: 'tab=paid' }} p={2} radius="md" bg="selected" focusRing={{ width: 2 }}>
          <Text>Paid orders</Text>
        </BoxLink>
      </Box>
    </RecordingRouter>
  ),
};
