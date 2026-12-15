import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { RowButton } from './RowButton';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof RowButton> = {
  title: 'Layout/RowButton/Tests',
  component: RowButton,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const onOpen = fn();

/** The whole row is one button, named by its label, and a press runs onClick. */
export const WholeRowIsTheButton: Story = {
  render: () => (
    <Box width={320}>
      <RowButton aria-label="Open Kitchen printer" onClick={onOpen} dataTestId="row" direction="row" gap={1} py={1.25}>
        <Text weight="semibold">Kitchen printer</Text>
      </RowButton>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole('button', { name: 'Open Kitchen printer' });
    await expect(row).toHaveAttribute('data-testid', 'row');
    await expect(Math.round(row.getBoundingClientRect().width)).toBe(320);
    await userEvent.click(canvas.getByText('Kitchen printer'));
    await expect(onOpen).toHaveBeenCalledTimes(1);
  },
};
