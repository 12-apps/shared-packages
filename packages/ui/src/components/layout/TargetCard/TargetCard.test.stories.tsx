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
  // Asserts the browser's hit test on the stretched `::after`, a `<button>` named by the heading alone and a heading element. A native card is one `Pressable` with no heading rank, named by all its text (TargetCard.native.test.tsx covers the one target, the press anywhere and the name).
  tags: ['native-skip'],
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

/** A heading of several lines is taller than the target: it overlaps neither neighbour. */
export const WrappingHeading: Story = {
  // Asserts the CSS box of a heading element round its words: the native card has neither the element nor the 40px button whose margins could pull neighbours in (TargetCard.native.test.tsx covers the name and the content read after it).
  tags: ['native-skip'],
  render: () => (
    <Box width={180}>
      <TargetCard heading="Screens at the counter and in the dining room" onClick={onOpen} icon={<Box width={24} height={24} bg="primary" />}>
        <Text variant="body" size="sm">All connected</Text>
      </TargetCard>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole('heading').getBoundingClientRect();
    await expect(heading.height).toBeGreaterThan(40);
    // The words stay inside the heading's own box, so they reach neither the icon nor the line below.
    const words = document.createRange();
    words.selectNodeContents(canvas.getByRole('button'));
    const text = words.getBoundingClientRect();
    await expect(text.top).toBeGreaterThanOrEqual(heading.top - 1);
    await expect(text.bottom).toBeLessThanOrEqual(heading.bottom + 1);
  },
};

/** A word longer than its column breaks inside the card: nothing scrolls sideways or paints over the next one. */
export const LongWordHeading: Story = {
  render: () => (
    <Box width={342} columns={2} gap={1.5}>
      <TargetCard heading="Superlonguissimaimpressoradacozinhadosfundos" onClick={onOpen} dataTestId="long">
        <Text variant="body" size="sm">All connected</Text>
      </TargetCard>
      <TargetCard heading="Printers" onClick={onOpen} dataTestId="short" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const long = canvas.getByTestId('long');
    // The words' own box, which is wider than the card's when the word does not break.
    const words = document.createRange();
    words.selectNodeContents(canvas.getByText(/^Superlonguissima/));
    await expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(long.getBoundingClientRect().right);
    // The column keeps its half: the word did not push the next card away.
    const short = canvas.getByTestId('short').getBoundingClientRect();
    await expect(Math.abs(long.getBoundingClientRect().width - short.width)).toBeLessThanOrEqual(1);
  },
};
