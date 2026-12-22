import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { BoxLink } from './BoxLink';
import { RecordingRouter } from '../../navigation/Link/Link.stories.fixture';
import { Text } from '../../typography/Text';

const meta: Meta<typeof BoxLink> = {
  title: 'Layout/BoxLink/Tests',
  component: BoxLink,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Tab reaches it, Enter follows it, and its content or its label names it. */
export const KeyboardAndName: Story = {
  render: () => (
    <RecordingRouter>
      <BoxLink to="/orders">
        <Text>Orders</Text>
      </BoxLink>
      <BoxLink to="/config" replace aria-label="Settings">
        <Text>S</Text>
      </BoxLink>
    </RecordingRouter>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const orders = await canvas.findByRole('link', { name: 'Orders' });
    const last = canvas.getByTestId('router-last');
    await userEvent.tab();
    await waitFor(() => expect(orders).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(last).toHaveTextContent('pushed /orders'));
    await userEvent.tab();
    await waitFor(() => expect(canvas.getByRole('link', { name: 'Settings' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(last).toHaveTextContent('replaced with /config'));
  },
};
