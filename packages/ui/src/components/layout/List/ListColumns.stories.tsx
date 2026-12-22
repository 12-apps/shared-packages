import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { List } from './List';
import { Button } from '../../form/Button/Button';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';

const meta: Meta<typeof List> = {
  title: 'Layout/List/Columns',
  component: List,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          "A list whose rows share their columns: the list declares the tracks, each `List.Cell` names its column, and a row that lacks a cell leaves the others where they are. Below `from`, the list's OWN width, each cell takes a line. A subgrid on the web, measured widths on native.",
      },
    },
  },
  tags: ['autodocs', 'component:List'],
};

export default meta;
type Story = StoryObj<typeof meta>;

interface Row {
  title: string;
  detail: string;
  button?: string;
  link?: string;
}

const ROWS: Row[] = [
  { title: 'Desktop app', detail: 'For the computer at the counter', button: 'Download', link: 'Copy link' },
  { title: 'Phone app', detail: 'Opens in the phone’s own store', button: 'Open the store', link: 'Copy link' },
  { title: 'Printer driver', detail: 'Only the link: there is nothing to download here', link: 'Copy the address' },
  { title: 'Scale bridge', detail: 'Only the button', button: 'Download' },
  { title: 'Web version', detail: 'Neither: it is already open' },
];

const LONG_WORD = 'installer-build-'.repeat(20).replaceAll('-', '');

const DownloadRow = ({ row, first }: { row: Row; first: boolean }) => (
  <List.Item py={1.5} bordered={first ? undefined : 'top'}>
    <List.Cell column={1}>
      <Text weight="semibold">{row.title}</Text>
      <Text color="secondary" size="sm">
        {row.detail}
      </Text>
    </List.Cell>
    {row.button ? (
      <List.Cell column={2}>
        <Button size="sm">{row.button}</Button>
      </List.Cell>
    ) : null}
    {row.link ? (
      <List.Cell column={3}>
        <Button size="sm" variant="ghost">
          {row.link}
        </Button>
      </List.Cell>
    ) : null}
  </List.Item>
);

const Downloads = ({ rows = ROWS, label = 'Downloads' }: { rows?: Row[]; label?: string }) => (
  <List columns={{ tracks: [1, 'auto', 'auto'], from: 640, gap: 1.5, stackGap: 1 }} aria-label={label}>
    {rows.map((row, index) => (
      <DownloadRow key={row.title} row={row} first={index === 0} />
    ))}
  </List>
);

/** Rows with every cell, without the button, without the link and with neither: each button and each link starts at one edge. */
export const MissingCells: Story = { render: () => <Downloads /> };

/** A word longer than its column breaks inside it; the columns after it do not move. */
export const LongWord: Story = {
  render: () => <Downloads rows={[...ROWS.slice(0, 2), { title: LONG_WORD, detail: LONG_WORD, button: 'Download', link: 'Copy link' }]} />,
};

/** One row alone: its `'auto'` columns are as wide as its own cells. */
export const OneRow: Story = { render: () => <Downloads rows={ROWS.slice(0, 1)} /> };

/** The same list in a box under `from` and in one over it, on one page: the list's width decides, not the window's. */
export const EachSideOfTheSwitch: Story = {
  render: () => (
    <Box gap={4}>
      <Box width={600} maxWidth="100%" bordered radius="lg" px={2}>
        <Downloads rows={ROWS.slice(0, 3)} label="Under the switch" />
      </Box>
      <Box width={760} maxWidth="100%" bordered radius="lg" px={2}>
        <Downloads rows={ROWS.slice(0, 3)} label="Over the switch" />
      </Box>
    </Box>
  ),
};
