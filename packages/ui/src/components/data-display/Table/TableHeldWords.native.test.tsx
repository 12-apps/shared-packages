/**
 * Words in a native Table's or DataGrid's cell are held to the cell. jsdom lays
 * nothing out, so the style is read here; the words breaking in the cell are
 * measured by KeepTogether's `InAGridCell` and `InATableCell` stories.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Table } from './Table.native';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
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
const isHeld = (testID: string): boolean => {
  const { flexShrink, minWidth } = getComputedStyle(screen.getByTestId(testID));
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

  it('are held each on its own, out of a fragment too, with no box added round them', () => {
    draw(
      inCell(
        <>
          {held}
          <RNText testID="more">{WORDS}</RNText>
        </>,
      ),
    );
    expect([isHeld('words'), isHeld('more')]).toEqual([true, true]);
    expect(screen.getByTestId('words').nextElementSibling).toBe(screen.getByTestId('more'));
  });

  it("keep the caller's own style, and a box is left as given", () => {
    draw(
      inCell(
        <>
          <RNText testID="own" style={{ flexShrink: 0 }}>
            {WORDS}
          </RNText>
          <Box testID="box">{held}</Box>
        </>,
      ),
    );
    expect([isHeld('own'), isHeld('box')]).toEqual([false, false]);
  });
});
