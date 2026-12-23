import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { expect, within } from 'storybook/test';

import { NativeSelect } from './index';
import { Box } from '../../layout/Box';

const meta: Meta<typeof NativeSelect> = {
  title: 'Form/NativeSelect/Tests',
  component: NativeSelect,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:NativeSelect'],
  args: { 'aria-label': 'Store', options: [{ value: '', label: 'All stores' }], value: '' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Both sizes draw their value whole: the padding leaves a line's height for it. */
export const ValueFits: Story = {
  // Measures the `<select>` element, which only the web build has.
  tags: ['native-skip'],
  render: (args): JSX.Element => (
    <Box>
      <NativeSelect {...args} size="md" data-testid="md" />
      <NativeSelect {...args} size="sm" data-testid="sm" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    for (const [id, height] of [['md', 56], ['sm', 40]] as const) {
      const select = within(canvasElement).getByTestId(id);
      const style = getComputedStyle(select);
      const room = select.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      await expect(room).toBeGreaterThanOrEqual(Number.parseFloat(style.lineHeight));
      await expect(select.getBoundingClientRect().height).toBe(height);
    }
  },
};
