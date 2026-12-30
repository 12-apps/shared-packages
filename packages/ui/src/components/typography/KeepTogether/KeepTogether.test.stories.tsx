import type { Meta, StoryObj } from '@storybook/react-vite';
import { Fragment, type JSX } from 'react';
import { expect, within } from 'storybook/test';

import { KeepTogether } from './index';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { DataGrid, type GridColumn } from '../../data-display/DataGrid';
import { Table } from '../../data-display/Table';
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

/**
 * Where `words` are drawn in `box`: the element that holds them, and one
 * rectangle for each of their lines. The web draws a held piece in an element
 * of its own; a device draws its characters in the `Text` round it, with
 * no-break spaces and word joiners among them, so the words are looked for and
 * not an element.
 */
const drawn = (box: Element, words: string): { element: Element | null; lines: DOMRect[] } => {
  const plain = (text: string): string => text.replaceAll('\u00A0', ' ').replaceAll('\u2060', '').trim();
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (plain(node.textContent ?? '') !== words) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const tops = new Map(Array.from(range.getClientRects(), (line) => [Math.round(line.top), line]));
    return { element: node.parentElement, lines: [...tops.values()] };
  }
  throw new Error(`"${words}" is not drawn`);
};

/** How far the words of `box` reach past its right edge, in px; 0 or less, they are all in it. */
const past = (box: Element): number => {
  const words = document.createRange();
  words.selectNodeContents(box);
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

const PIECES = ['Souza · DRIVER', 'Souza - DRIVER', 'Souza -- DRIVER', 'Souza – DRIVER', 'A123–4567 km/h'];

/** Words that do not fit beside the text before them go down whole, a hyphen or a dash among them too. */
export const GoesDownWhole: Story = {
  render: () => (
    <>
      {PIECES.map((words) => (
        <Fragment key={words}>{page(words, true, 260)}</Fragment>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const boxes = within(canvasElement).getAllByTestId('page');
    for (const [at, words] of PIECES.entries()) {
      const { lines } = drawn(boxes[at]!, words);
      await expect(lines).toHaveLength(1);
      await expect(Math.round(lines[0]!.left)).toBe(Math.round(boxes[at]!.getBoundingClientRect().left));
    }
  },
};

/** Let go, they are text as any other: they start beside the text before them and wrap at their spaces. */
export const LetGoWraps: Story = {
  render: () => page('Souza · DRIVER', false, 260),
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement, 'Souza · DRIVER').lines).toHaveLength(2);
  },
};

/** Held words wider than a 320 px screen at a 32 px root font wrap inside it: no sideways scroll, nothing cut. */
export const WiderThanTheLine: Story = {
  render: () => page('Albuquerque-Montenegro-da-Silveira · RESPONSIBLE DRIVER'),
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByTestId('page');
    await atLargeType(async () => {
      await expect(past(box)).toBeLessThanOrEqual(0);
      await expect(drawn(box, 'Albuquerque-Montenegro-da-Silveira · RESPONSIBLE DRIVER').lines.length).toBeGreaterThan(1);
    });
  },
};

const LONG = 'Wolfeschlegelsteinhausenbergerdorffmontenegros';

/** One long word in a 320 px container, under the width it is held from. */
const underItsWidth = (held: boolean): JSX.Element => (
  <Box container="page" width="px(320)" dataTestId="page">
    <Text>
      by{' '}
      <KeepTogether from={800} container="page" held={held}>
        {LONG}
      </KeepTogether>
    </Text>
  </Box>
);

/** Under the width they are held from, let go or not, a word wider than the box breaks inside it. */
export const BreaksUnderItsWidth: Story = {
  render: () => (
    <>
      {underItsWidth(false)}
      {underItsWidth(true)}
    </>
  ),
  play: async ({ canvasElement }) => {
    const boxes = within(canvasElement).getAllByTestId('page');
    const inside = async (): Promise<void> => {
      for (const box of boxes) await expect(past(box)).toBeLessThanOrEqual(0);
    };
    await inside();
    await atLargeType(inside);
  },
};

const IN_A_CELL = 'Albuquerque-Montenegro · RESPONSIBLE DRIVER';
const NAMES = [
  { id: 'a', name: LONG },
  { id: 'b', name: IN_A_CELL },
];

/** One long word let go, and a few words held, each wider than its column. */
const nameOf = (row: (typeof NAMES)[number]): JSX.Element => (
  <Text>{row.id === 'a' ? <KeepTogether from={800} held={false}>{row.name}</KeepTogether> : <KeepTogether>{row.name}</KeepTogether>}</Text>
);
const NAME_COLUMN: GridColumn<(typeof NAMES)[number]> = {
  id: 'name',
  header: 'Name',
  accessor: 'name',
  width: 160,
  cell: ({ row }) => nameOf(row),
};

/** At the root font given and at 32 px, both names are drawn whole in their cells: the column widens (web) or the words break (a device). */
const staysInItsCell = async (canvasElement: HTMLElement): Promise<void> => {
  await within(canvasElement).findByText('a');
  const inside = async (): Promise<void> => {
    for (const { name } of NAMES) {
      const { element } = drawn(canvasElement, name);
      await expect(past(element!.closest('td, [role="gridcell"], [role="cell"]')!)).toBeLessThanOrEqual(0);
    }
  };
  await inside();
  await atLargeType(inside);
};

/** Words wider than their column stay in a grid's cell, held or let go. */
export const InAGridCell: Story = {
  render: () => (
    <Box width="px(320)">
      <DataGrid rows={NAMES} columns={[NAME_COLUMN, { id: 'code', header: 'Code', accessor: 'id', width: 80 }]} emptyText="No names" copy={EN_US_DATA_GRID_COPY} />
    </Box>
  ),
  play: ({ canvasElement }) => staysInItsCell(canvasElement),
};

/** Words wider than their column stay in a table's cell, held or let go. */
export const InATableCell: Story = {
  render: () => (
    <Box width="px(320)">
      <Table
        columns={[
          { key: 'name', label: 'Name', width: 160, render: (_value, row) => nameOf(row as (typeof NAMES)[number]) },
          { key: 'id', label: 'Code', width: 80 },
        ]}
        data={NAMES}
        emptyText="No names"
      />
    </Box>
  ),
  play: ({ canvasElement }) => staysInItsCell(canvasElement),
};

/** The line under or through a text goes on under or through its held words. */
export const KeepsTheLineOfItsText: Story = {
  render: () => (
    <>
      <Text underline>
        by Ana <KeepTogether>Souza · UNDER</KeepTogether>
      </Text>
      <Text strikethrough>
        by Ana <KeepTogether>Souza · THROUGH</KeepTogether>
      </Text>
      <Text>
        by Ana <KeepTogether>Souza · PLAIN</KeepTogether>
      </Text>
    </>
  ),
  play: async ({ canvasElement }) => {
    const line = (text: string): string => getComputedStyle(drawn(canvasElement, text).element!).textDecorationLine;
    await expect(['Souza · UNDER', 'Souza · THROUGH', 'Souza · PLAIN'].map(line)).toEqual(['underline', 'line-through', 'none']);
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

/**
 * Held, the words widen a table's column; let go, they do not, and the piece
 * inside stays whole. Web only: a device has no table that sizes a column from
 * its words (the native `Table` gives each column its width).
 */
export const LetGoInATable: Story = {
  tags: ['native-skip'],
  render: () => (
    <>
      {column(true, 'held')}
      {column(false, 'let-go')}
    </>
  ),
  play: async ({ canvasElement }) => {
    const [held, letGo] = ['held', 'let-go'].map((id) => within(canvasElement).getByTestId(id));
    await expect(past(held!)).toBeGreaterThan(0);
    await expect(past(letGo!)).toBeLessThanOrEqual(0);
    await expect(drawn(letGo!, 'da · DRIVER').lines).toHaveLength(1);
  },
};
