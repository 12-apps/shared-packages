import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Table } from './Table';
import type { ColumnConfig, TableProps } from './Table.types';
import { Icon } from '../../../icons/Icon';
import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';

/**
 * A comparison: things across, what they have down. One file for both
 * renderers: the native Storybook draws the same stories with
 * `Table.native.tsx`.
 */
const meta: Meta<typeof Table> = {
  title: 'Data Display/Table/Comparison',
  component: Table,
  parameters: { layout: 'fullscreen' },
  tags: ['component:Table'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const included = (value: unknown): string | undefined =>
  typeof value === 'boolean' ? (value ? 'Included' : 'Not included') : undefined;

/** A yes or a no as a mark, whose words are the column's `cellLabel`; anything else as text. */
const mark = (value: unknown): React.ReactNode =>
  typeof value === 'boolean' ? (
    <Box direction="row" justify="center">
      <Icon name={value ? 'Check' : 'Remove'} size="sm" color={value ? 'success' : 'neutral'} />
    </Box>
  ) : (
    <Text size="sm" align="center" wrapAnywhere>
      {String(value ?? '')}
    </Text>
  );

const words = (value: unknown): React.ReactNode => (
  <Text size="sm" wrapAnywhere>
    {String(value)}
  </Text>
);

/** A name over which a small word may sit: the header of one thing compared. */
const NameWithNote: React.FC<{ name: string; note?: string }> = ({ name, note }) => (
  <Box>
    {note !== undefined && (
      <Text size="xs" weight="bold" align="center" wrapAnywhere>
        {note}
      </Text>
    )}
    <Text size="sm" weight="bold" align="center" wrapAnywhere>
      {name}
    </Text>
  </Box>
);

const FEATURE: ColumnConfig = { key: 'feature', label: 'Feature', rowHeader: true, minWidth: 140, render: words };

const thing = (key: string, name: string, more: Partial<ColumnConfig> = {}): ColumnConfig => ({
  key,
  label: name,
  align: 'center',
  minWidth: 88,
  headerVerticalAlign: 'bottom',
  header: <NameWithNote name={name} />,
  cellLabel: included,
  render: mark,
  ...more,
});

const COLUMNS: ColumnConfig[] = [
  FEATURE,
  thing('oak', 'Oak'),
  thing('pine', 'Pine', { shaded: true, header: <NameWithNote name="Pine" note="Yours" /> }),
];

const SECTIONS: NonNullable<TableProps['sections']> = [
  {
    key: 'body',
    title: 'Body',
    data: [
      { id: 'drawers', feature: 'Drawers', oak: '2', pine: 'Up to 6' },
      { id: 'lock', feature: 'Lock on every door', oak: false, pine: true },
      { id: 'legs', feature: 'Adjustable legs', oak: true, pine: true },
    ],
  },
  {
    key: 'finish',
    title: 'Finish',
    data: [
      { id: 'oil', feature: 'Oiled by hand', oak: true, pine: false },
      { id: 'colours', feature: 'Colours', oak: '1', pine: '12' },
    ],
  },
];

/** The page's ground, and the frame a `plain` table sits in. */
const Framed: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box p={2} bg="default">
    <Box bg="paper" radius="md" bordered overflow="hidden">
      {children}
    </Box>
  </Box>
);

const compared = (props: Partial<TableProps>): Story => ({
  render: () => (
    <Framed>
      <Table variant="plain" density="compact" emptyText="Nothing to compare" columns={COLUMNS} sections={SECTIONS} {...props} />
    </Framed>
  ),
});

/** Row headers, two sections, a shaded column with a word over its name, and marks a screen reader hears as words. */
export const Comparison: Story = compared({});

/** The same table with no frame of its own to sit in, at the normal density. */
export const DefaultVariant: Story = {
  render: () => (
    <Box p={2} bg="default">
      <Table emptyText="Nothing to compare" columns={COLUMNS} sections={SECTIONS} />
    </Box>
  ),
};

const NAMES = ['Oak', 'Pine', 'Walnut', 'Birch', 'Cherry'];
const manyRows = [
  { id: 'lock', feature: 'Lock on every door', ...Object.fromEntries(NAMES.map((name, at) => [name, at % 2 === 0])) },
  { id: 'drawers', feature: 'Drawers', ...Object.fromEntries(NAMES.map((name, at) => [name, String(at + 1)])) },
];

/** One column to six: a table wider than its frame scrolls sideways inside it. */
export const OneToSixColumns: Story = {
  render: () => (
    <Box p={2} gap={2} bg="default">
      {[0, ...NAMES.keys()].map((_, count) => (
        <Box key={count} bg="paper" radius="md" bordered overflow="hidden">
          <Table
            variant="plain"
            density="compact"
            emptyText="Nothing to compare"
            columns={[FEATURE, ...NAMES.slice(0, count).map((name, at) => thing(name, name, { shaded: at === 1 }))]}
            data={manyRows}
          />
        </Box>
      ))}
    </Box>
  ),
};

/** Names and labels with no space to wrap at break inside their column. */
export const LongUnbrokenNames: Story = compared({
  columns: [
    FEATURE,
    thing('oak', 'Quartersawnwhiteoakheartwood'),
    thing('pine', 'Pine', { shaded: true, header: <NameWithNote name="Longleafyellowpine" note="Yourscurrentlyselected" /> }),
  ],
  sections: [
    {
      key: 'body',
      title: 'Thesectionheadingthathasnotasinglespacetowrapatanywhereinit',
      data: [
        { id: 'long', feature: 'Selfclosinghingemechanismwithsoftstop', oak: 'Unlimitedadjustments', pine: true },
        { id: 'wrap', feature: 'A long label made of short words that wraps over several lines in its column', oak: true, pine: 'Up to 100 a month' },
      ],
    },
  ],
});

/** A section with no title has no heading, one with no rows draws nothing, and an empty cell is an empty box. */
export const NoTitlesAndAnEmptyCell: Story = compared({
  sections: [
    { key: 'first', data: [{ id: 'drawers', feature: 'Drawers', oak: '', pine: 'Up to 6' }] },
    { key: 'none', title: 'A section with no rows', data: [] },
    { key: 'last', data: [{ id: 'lock', feature: 'Lock on every door', oak: true }] },
  ],
});

/** No section has a row: the table's empty state. */
export const Empty: Story = compared({ sections: [{ key: 'none', title: 'A section with no rows', data: [] }] });

const TALL = 'A label that takes several lines, so the other cells have a height to sit in';

/** The top, the middle and the bottom of a tall row; the header may sit elsewhere than its column's cells. */
export const VerticalPlaces: Story = compared({
  columns: [
    { ...FEATURE, width: 140 },
    thing('oak', 'Top', { verticalAlign: 'top', headerVerticalAlign: undefined }),
    thing('pine', 'Middle', { verticalAlign: 'middle', shaded: true }),
    thing('elm', 'Bottom', { verticalAlign: 'bottom', headerVerticalAlign: 'top' }),
  ],
  sections: undefined,
  data: [{ id: 'tall', feature: TALL, oak: 'Top', pine: 'Middle', elm: 'Bottom' }],
});

/** Sections with the table's other features: sorting, selection and stripes that start again in each section. */
export const WithSortingAndSelection: Story = {
  render: function Sorted() {
    const [selectedRows, setSelectedRows] = React.useState<(string | number)[]>(['lock']);
    return (
      <Box p={2} bg="default">
        <Table
          variant="striped"
          emptyText="Nothing to compare"
          columns={COLUMNS.map(column => ({ ...column, minWidth: 140 }))}
          sections={SECTIONS}
          sortable
          sortConfig={{ key: 'pine', direction: 'asc' }}
          selectable
          selectedRows={selectedRows}
          onSelectionChange={setSelectedRows}
        />
      </Box>
    );
  },
};
