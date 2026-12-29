import Box from '@mui/material/Box/index.js';
import Stack from '@mui/material/Stack/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { CompactAlert } from './CompactAlert';
import { Alert } from '../Alert';

const meta = {
  title: 'Feedback/CompactAlert',
  component: CompactAlert,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:CompactAlert'],
  args: {
    variant: 'danger',
    closable: true,
    closeLabel: 'Close',
    title: 'Table 12',
    description: 'The order was not sent. Try again.',
  },
} satisfies Meta<typeof CompactAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Beside the `Alert` it is the tight form of, in the width of a small phone. */
export const BesideTheAlert: Story = {
  render: (args) => (
    <Box sx={{ width: 288 }}>
      <Stack spacing={2}>
        <Alert {...args} />
        <CompactAlert {...args} />
      </Stack>
    </Box>
  ),
};

/** Words alone, for the narrowest places. */
export const WithoutIcon: Story = { args: { showIcon: false, title: undefined } };
