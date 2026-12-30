/**
 * Words in a native Table's or DataGrid's cell are held to the cell. jsdom lays
 * nothing out, so the style is read here; the words breaking in the cell are
 * measured by KeepTogether's `InAGridCell` and `InATableCell` stories.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Table } from './Table.native';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';
import { KeepTogether } from '../../typography/KeepTogether/KeepTogether.native';
import { Text } from '../../typography/Text/Text.native';
import { DataGrid } from '../DataGrid/DataGrid.native';

const WORDS = 'Montenegro · DRIVER';
const held = (
  <Text testID="words">
    <KeepTogether>{WORDS}</KeepTogether>
  </Text>
);

const inTable = (content: React.ReactNode): React.JSX.Element => (
  <Table columns={[{ key: 'name', label: 'Name', width: 120, render: () => content }]} data={[{ name: 'a' }]} emptyText="No names" />
);
const inGrid = (content: React.ReactNode): React.JSX.Element => (
  <DataGrid
    rows={[{ id: 'a', name: 'a' }]}
    columns={[{ id: 'name', header: 'Name', accessor: 'name', width: 120, cell: () => content }]}
    emptyText="No names"
    copy={EN_US_DATA_GRID_COPY}
  />
);

const draw = (element: React.JSX.Element) => render(<UiProvider>{element}</UiProvider>);
/** Whether what `testID` names may be narrower than its longest run. */
const isHeld = (testID: string): boolean => mayShrink(screen.getByTestId(testID));
const mayShrink = (element: Element): boolean => {
  const { flexShrink, minWidth } = getComputedStyle(element);
  return flexShrink === '1' && minWidth === '0px';
};

describe.each([
  ['Table', inTable],
  ['DataGrid', inGrid],
])('words in a native %s cell', (_name, inCell) => {
  it('are held to it, so a run wider than the column breaks in it', () => {
    draw(inCell(held));
    expect(isHeld('words')).toBe(true);
  });

  it('are held out of a fragment too, beside a child that draws nothing', () => {
    draw(inCell(<>{false}<>{held}</></>));
    expect(isHeld('words')).toBe(true);
  });

  // Two texts that may both shrink share the lack of room, and a short amount would break inside its digits.
  it.each([
    ['a text', <RNText key="x" testID="other">{WORDS}</RNText>],
    ['a box', <Box key="x" testID="other"><Text>{WORDS}</Text></Box>],
    ['an icon', <Icon key="x" name="ArrowUpward" testID="other" />],
  ])('are left as given beside %s, out of a fragment too', (_name, other) => {
    draw(inCell(<>{held}<>{other}</></>));
    expect([isHeld('words'), isHeld('other')]).toEqual([false, false]);
  });

  // The name gives way, never the amount: neither takes the hold, so the amount keeps the width of its digits.
  it.each([
    ['a text', <Text key="n" testID="name">Ana Beatriz Souza</Text>],
    ['a bare string', 'Ana Beatriz Souza'],
  ])('leave the digits of an amount whole beside %s that holds a name', (_name, name) => {
    draw(inCell(<>{name}<Text testID="amount">R$ 1.234,56</Text></>));
    const shrinkable = [screen.getByText('Ana Beatriz Souza'), screen.getByTestId('amount')].filter(mayShrink);
    expect(shrinkable).toEqual([]);
  });

  it("keep the caller's own style, and a box is left as given", () => {
    const own = <RNText testID="own" style={{ flexShrink: 0 }}>{WORDS}</RNText>;
    const { unmount } = draw(inCell(own));
    expect(isHeld('own')).toBe(false);
    unmount();
    draw(inCell(<Box testID="box">{held}</Box>));
    expect(isHeld('box')).toBe(false);
  });
});

describe('words drawn in a slot that is not a cell', () => {
  // One text alone: the rule of a cell holds only that, so a slot that took it would show here.
  const slot = <Text testID="words">{WORDS}</Text>;
  const columns = [{ key: 'name', label: 'Name', width: 120 }];
  const table = (props: Partial<React.ComponentProps<typeof Table>>): React.JSX.Element => (
    <Table columns={columns} data={[{ name: 'a' }]} emptyText="No names" {...props} />
  );
  const grid = (props: Partial<React.ComponentProps<typeof DataGrid>>): React.JSX.Element => (
    <DataGrid rows={[]} columns={[{ id: 'name', header: 'Name', accessor: 'name' }]} emptyText="No names" copy={EN_US_DATA_GRID_COPY} {...props} />
  );

  // A slot is a column, some of a fixed height: a text that may shrink there loses lines, not width.
  it.each([
    ["a table's empty state", table({ data: [], emptyStateComponent: slot })],
    ["a table's loading state", table({ loading: true, loadingComponent: slot })],
    ["a table's own row", table({ renderRow: () => slot })],
    ["a section's heading", table({ sections: [{ key: 'one', title: slot, data: [{ name: 'a' }] }] })],
    ["a grid's empty state", grid({ emptyState: slot })],
    ["a grid's error", grid({ error: slot })],
    ["a comparison's cell, a column of its own", table({ columns: [{ key: 'name', label: 'Name', rowHeader: true, render: () => slot }] })],
  ])('keep their height in %s', (_name, element) => {
    draw(element);
    expect(getComputedStyle(screen.getByTestId('words')).flexShrink).not.toBe('1');
  });

  it("keep their height in a grid row's detail", () => {
    draw(grid({ rows: [{ id: 'a', name: 'a' }], expansion: { render: () => slot } }));
    fireEvent.click(screen.getByTestId('datagrid-row-0-expand'));
    expect(getComputedStyle(screen.getByTestId('words')).flexShrink).not.toBe('1');
  });
});

describe.each([
  ['Table', <Table key="t" columns={[{ key: 'name', label: 'Name', width: 120, header: held }]} data={[]} emptyText="No names" />],
  [
    'DataGrid',
    <DataGrid
      key="g"
      rows={[{ id: 'a', name: 'a' }]}
      columns={[{ id: 'name', header: 'Name', accessor: 'name', width: 120, headerCell: () => held }]}
      emptyText="No names"
      copy={EN_US_DATA_GRID_COPY}
    />,
  ],
])('words in a native %s header', (_name, element) => {
  // The Table draws a caller's header in a box of its own that may shrink: that box holds the words.
  it('are held to it', () => {
    draw(element);
    const words = screen.getByTestId('words');
    expect([words, words.parentElement as Element].filter(mayShrink)).toHaveLength(1);
  });
});
