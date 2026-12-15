import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { FactList } from './FactList';
import { Box } from '../../layout/Box';

const meta: Meta<typeof FactList> = {
  title: 'Data Display/FactList/Tests',
  component: FactList,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const facts = [
  { key: 'state', label: 'State', value: 'Connected', dataTestId: 'v-state' },
  { key: 'activity', label: 'Last printed', value: 'Today at 12:40', dataTestId: 'v-activity' },
];

const rect = (el: HTMLElement) => el.getBoundingClientRect();

/** Wide: each value beside its label, the values in one column. */
export const WideSideBySide: Story = {
  render: () => (
    <Box width={520}>
      <FactList facts={facts} dataTestId="facts" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const label = canvas.getByText('State');
    const state = canvas.getByTestId('v-state');
    await waitFor(() => expect(rect(state).left).toBeGreaterThan(rect(label).right));
    await expect(Math.round(rect(state).left)).toBe(Math.round(rect(canvas.getByTestId('v-activity')).left));
  },
};

/** Narrow: each value under its label. */
export const NarrowStacks: Story = {
  render: () => (
    <Box width={300}>
      <FactList facts={facts} dataTestId="facts" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const label = canvas.getByText('State');
    await waitFor(() => expect(rect(canvas.getByTestId('v-state')).top).toBeGreaterThanOrEqual(rect(label).bottom - 1));
  },
};
