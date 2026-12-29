import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { expect, within } from 'storybook/test';

import { KeepTogether } from './index';
import { Box } from '../../layout/Box';
import { Text } from '../Text';

const meta: Meta<typeof KeepTogether> = {
  title: 'Typography/KeepTogether/Tests',
  component: KeepTogether,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'test', 'component:KeepTogether'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const page = (children: string, held = true, width = 320): JSX.Element => (
  <Box width={`px(${width})`} dataTestId="page">
    <Text>
      Delivered by Ana Beatriz{' '}
      <KeepTogether held={held}>{children}</KeepTogether>
    </Text>
  </Box>
);

const lines = (element: HTMLElement): number =>
  Math.round(element.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(element).lineHeight));

/** How far the words of `element` reach past the right edge of `box`, in px; 0 or less, they are all in it. */
const past = (element: Element, box: Element): number => {
  const words = document.createRange();
  words.selectNodeContents(element);
  const right = Math.max(...Array.from(words.getClientRects(), (line) => line.right));
  return Math.floor(right - box.getBoundingClientRect().right);
};

/** Runs `check` with a 32 px root font, the largest a reader sets, and puts the root back. */
const atLargeType = async (check: () => Promise<void>): Promise<void> => {
  const root = document.documentElement;
  const before = root.style.fontSize;
  root.style.fontSize = '32px';
  try {
    await check();
  } finally {
    root.style.fontSize = before;
  }
};

/** Words that do not fit beside the text before them go down whole. */
export const GoesDownWhole: Story = {
  render: () => page('Souza · DRIVER', true, 260),
  play: async ({ canvasElement }) => {
    const piece = within(canvasElement).getByText('Souza · DRIVER');
    await expect(lines(piece)).toBe(1);
    await expect(piece.getBoundingClientRect().left).toBe(canvasElement.querySelector('[data-testid="page"]')!.getBoundingClientRect().left);
  },
};

/** Held words wider than a 320 px screen at a 32 px root font wrap inside it: no sideways scroll, nothing cut. */
export const WiderThanTheLine: Story = {
  render: () => page('Albuquerque-Montenegro-da-Silveira · RESPONSIBLE DRIVER'),
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByTestId('page');
    const piece = within(canvasElement).getByText(/^Albuquerque/);
    await atLargeType(async () => {
      await expect(past(box, box)).toBeLessThanOrEqual(0);
      await expect(lines(piece)).toBeGreaterThan(1);
    });
  },
};

const column = (held: boolean, id: string): JSX.Element => (
  <Box width="px(120)" dataTestId={id}>
    <table>
      <tbody>
        <tr>
          <td>
            <Text>
              <KeepTogether held={held}>
                Montenegro
                <KeepTogether>da · DRIVER</KeepTogether>
              </KeepTogether>
            </Text>
          </td>
        </tr>
      </tbody>
    </table>
  </Box>
);

/** Held, the words widen a table's column; let go, they do not, and the piece inside stays whole. */
export const LetGoInATable: Story = {
  render: () => (
    <>
      {column(true, 'held')}
      {column(false, 'let-go')}
    </>
  ),
  play: async ({ canvasElement }) => {
    const [held, letGo] = ['held', 'let-go'].map((id) => within(canvasElement).getByTestId(id));
    await expect(past(held!, held!)).toBeGreaterThan(0);
    await expect(past(letGo!, letGo!)).toBeLessThanOrEqual(0);
    await expect(lines(within(letGo!).getByText('da · DRIVER'))).toBe(1);
  },
};
