import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { List } from './List';
import { Button } from '../../form/Button/Button';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';

const meta: Meta<typeof List> = {
  title: 'Layout/List/Columns/Tests',
  component: List,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:List'],
};

export default meta;
type Story = StoryObj<typeof meta>;

interface Row {
  id: string;
  text?: string;
  /** Widths of the boxes in the two `'auto'` columns; none where the row lacks the cell. */
  button?: number;
  link?: number;
}

const FROM = 640;
const GAP = 12;
const LONG_WORD = 'unbroken'.repeat(60);

/** A list `width` px wide, on every screen: the box decides, never the window. */
const Rows = ({ width, rows, prefix = '' }: { width: number; rows: Row[]; prefix?: string }) => (
  <Box width={width} flexShrink={0}>
    <List columns={{ tracks: [1, 'auto', 'auto'], from: FROM, gap: 1.5, stackGap: 1 }} dataTestId={`${prefix}list`}>
      {rows.map(({ id, text, button, link }) => (
        <List.Item key={id} py={1.5} dataTestId={`${prefix}${id}`}>
          <List.Cell column={1} dataTestId={`${prefix}${id}-text`}>
            <Text>{text ?? id}</Text>
          </List.Cell>
          {button ? (
            <List.Cell column={2}>
              <Box width={button} height={32} bg="primary" dataTestId={`${prefix}${id}-button`} />
            </List.Cell>
          ) : null}
          {link ? (
            <List.Cell column={3}>
              <Box width={link} height={32} bg="secondary" dataTestId={`${prefix}${id}-link`} />
            </List.Cell>
          ) : null}
        </List.Item>
      ))}
    </List>
  </Box>
);

const rectsIn = (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  return (id: string) => canvas.getByTestId(id).getBoundingClientRect();
};

const MIXED: Row[] = [
  { id: 'full', button: 90, link: 70 },
  { id: 'wider', button: 150, link: 110 },
  { id: 'no-button', link: 60 },
  { id: 'no-link', button: 40 },
  { id: 'text-only' },
];

/** Every button starts at one x and every link at another, in a row that lacks a cell too. */
export const OneEdgePerColumn: Story = {
  name: '📐 One Edge Per Column',
  render: () => <Rows width={900} rows={MIXED} />,
  play: async ({ canvasElement }) => {
    const rect = rectsIn(canvasElement);
    // The widest link (110) ends the list; the widest button (150) ends a gap before it.
    await waitFor(() => expect(rect('full-link').left - rect('list').left).toBeCloseTo(900 - 110, 0));
    for (const id of ['wider-link', 'no-button-link']) await expect(rect(id).left).toBeCloseTo(rect('full-link').left, 0);
    await expect(rect('full-button').left - rect('list').left).toBeCloseTo(900 - 110 - GAP - 150, 0);
    for (const id of ['wider-button', 'no-link-button']) await expect(rect(id).left).toBeCloseTo(rect('full-button').left, 0);
    // The text takes the rest, the same in every row.
    for (const { id } of MIXED) await expect(rect(`${id}-text`).width).toBeCloseTo(900 - 110 - 150 - 2 * GAP, 0);
  },
};

/** A word longer than its column stays inside it. */
export const LongWordStaysInItsColumn: Story = {
  name: '📏 Long Word Stays In Its Column',
  render: () => <Rows width={700} rows={[{ id: 'long', text: LONG_WORD, button: 90, link: 70 }, { id: 'short', button: 90, link: 70 }]} />,
  play: async ({ canvasElement }) => {
    const rect = rectsIn(canvasElement);
    // Aligned, not only equal: native draws its first frame stacked, where both start at the list's edge.
    await waitFor(() => expect(rect('long-button').left - rect('list').left).toBeCloseTo(700 - 70 - GAP - 90, 0));
    await expect(rect('short-button').left).toBeCloseTo(rect('long-button').left, 0);
    const words = document.createRange();
    words.selectNodeContents(within(canvasElement).getByText(LONG_WORD));
    await expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(rect('long-button').left - GAP + 1);
    await expect(rect('long-link').right).toBeLessThanOrEqual(rect('list').right + 1);
  },
};

/** One px under `from` each cell is a line; at `from` the row is one line. */
export const EachSideOfTheSwitch: Story = {
  name: '↔️ Each Side Of The Switch',
  render: () => (
    <Box gap={3}>
      <Rows width={FROM - 1} rows={MIXED} prefix="under-" />
      <Rows width={FROM} rows={MIXED} prefix="at-" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const rect = rectsIn(canvasElement);
    await waitFor(() => expect(rect('at-full-button').top).toBeCloseTo(rect('at-full-link').top, 0));
    await expect(rect('at-full-button').left).toBeGreaterThan(rect('at-full-text').left);
    // Under it: text, button, link, one under another from the list's own edge, 8px apart.
    await expect(rect('under-full-text').width).toBeCloseTo(FROM - 1, 0);
    await expect(rect('under-full-button').top - rect('under-full-text').bottom).toBeCloseTo(8, 0);
    await expect(rect('under-full-link').top - rect('under-full-button').bottom).toBeCloseTo(8, 0);
    await expect(rect('under-full-link').left).toBeCloseTo(rect('under-list').left, 0);
  },
};

const Changing = () => {
  const [step, setStep] = React.useState(0);
  const rows: Row[] = [
    { id: 'first', button: step === 1 ? 200 : 80, link: 60 },
    ...(step === 2 ? [{ id: 'late', button: 170, link: 60 }] : []),
  ];
  return (
    <Box gap={2}>
      <Button onClick={() => setStep((current) => current + 1)}>Next</Button>
      <Rows width={900} rows={rows} />
    </Box>
  );
};

/** The columns follow a cell that grows, a row that comes and a row that goes. */
export const FollowsItsRows: Story = {
  name: '🔁 Follows Its Rows',
  render: () => <Changing />,
  play: async ({ canvasElement }) => {
    const rect = rectsIn(canvasElement);
    const next = within(canvasElement).getByRole('button', { name: 'Next' });
    /** The button column starts its own width, a gap and the link column before the list's end. */
    const settlesAt = (button: number) =>
      waitFor(() => expect(rect('list').right - rect('first-button').left).toBeCloseTo(button + GAP + 60, 0));
    await settlesAt(80);
    await userEvent.click(next);
    await settlesAt(200);
    await userEvent.click(next);
    await settlesAt(170);
    await userEvent.click(next);
    await settlesAt(80);
  },
};
