import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { TargetCard } from './TargetCard';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof TargetCard> = {
  title: 'Layout/TargetCard/Tests',
  component: TargetCard,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const onOpen = fn();

/** The browser's own hit test: every point of the card lands on the heading's button. */
export const WholeCardIsTheTarget: Story = {
  render: () => (
    <Box width={240}>
      <TargetCard heading="Printers" onClick={onOpen} dataTestId="card">
        <Text variant="body" size="sm">All connected</Text>
      </TargetCard>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByTestId('card');
    const button = canvas.getByRole('button', { name: 'Printers' });
    const at = (element: Element): Element | null => {
      const box = element.getBoundingClientRect();
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    };
    await expect(at(canvas.getByText('All connected'))).toBe(button);
    const edge = card.getBoundingClientRect();
    await expect(document.elementFromPoint(edge.left + 4, edge.bottom - 4)).toBe(button);
    await userEvent.click(at(canvas.getByText('All connected')) as Element);
    await expect(onOpen).toHaveBeenCalledTimes(1);
    // 40px a side of its own, without the heading's line growing with it.
    await expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(40);
    const heading = canvas.getByRole('heading', { name: 'Printers' });
    await expect(heading.getBoundingClientRect().height).toBeLessThan(40);
  },
};
