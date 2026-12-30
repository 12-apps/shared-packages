import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { expect, within } from 'storybook/test';

import { InlineText } from './index';
import { PT_BR_DATA_STATE_COPY } from '../../../pt-BR';
import { Table } from '../../data-display/Table';
import { Box } from '../../layout/Box';

const meta: Meta<typeof InlineText> = {
  title: 'Typography/InlineText/Tests',
  component: InlineText,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:InlineText'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const DENSITIES = ['compact', 'normal'] as const;

/** The look a reader sees: what the browser computed, not what the element was given. */
const lookOf = (element: Element): string[] => {
  const { fontSize, lineHeight, letterSpacing, fontWeight, fontFamily, color } = window.getComputedStyle(element);
  return [fontSize, lineHeight, letterSpacing, fontWeight, fontFamily, color];
};

/** Words in a table's cell are drawn in the cell's own type, whatever the table's density. */
export const TakesTheTypeOfItsCell: Story = {
  render: (): JSX.Element => (
    <>
      {DENSITIES.map((density) => (
        <Table
          key={density}
          density={density}
          emptyText={PT_BR_DATA_STATE_COPY.empty}
          columns={[
            { key: 'name', label: 'Name', render: () => <InlineText dataTestId={density}>Lamp</InlineText> },
            // Words beside an element: the table draws them in its cell's type.
            { key: 'room', label: 'Room', render: () => <>{`Kitchen ${density}`}<Box /></> },
          ]}
          data={[{ name: 'Lamp', room: 'Kitchen' }]}
        />
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const sizes: string[] = [];
    for (const density of DENSITIES) {
      const words = within(canvasElement).getByTestId(density);
      const cellWords = within(canvasElement).getByText(`Kitchen ${density}`);
      await expect(lookOf(words)).toEqual(lookOf(cellWords));
      sizes.push(lookOf(words)[0] ?? '');
    }
    // Two sizes: the cell decides, not a default of the words.
    await expect(new Set(sizes).size).toBe(2);
  },
};
