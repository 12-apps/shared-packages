import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, within } from 'storybook/test';

import { FilterTrigger } from './FilterTrigger.native';
import { getContrastRatio } from '../../../tokens/color';
import { Box } from '../Box/Box.native';

/** The native "Filtros" toggle, with the count of the filters that are on. */
const meta: Meta<typeof FilterTrigger> = {
  title: 'Layout/ContentToolbar/FilterTrigger/Native',
  component: FilterTrigger,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:ContentToolbar'],
  decorators: [
    (Story) => (
      // The screen's own surface, so the night theme is seen on its paper.
      <Box bg="paper" p={2}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof FilterTrigger>;

function CountedToggle(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return <FilterTrigger open={open} onOpenChange={setOpen} activeCount={3} />;
}

/** Three filters on: the count is read on its own pill, at 11.2px bold. */
export const Count: Story = {
  render: () => <CountedToggle />,
  play: async ({ canvasElement }) => {
    const badge = within(canvasElement).getByTestId('toggle-filters-btn-count');
    const count = within(badge).getByText('3');
    const ratio = getContrastRatio(getComputedStyle(count).color, getComputedStyle(badge).backgroundColor);
    await expect(ratio).toBeGreaterThanOrEqual(4.5);
  },
};
