import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InlineText } from './index.native';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { DataGrid } from '../../data-display/DataGrid/index.native';
import { Table } from '../../data-display/Table/index.native';
import { Modal } from '../../feedback/Modal/index.native';
import { ContextMenu } from '../../navigation/ContextMenu/index.native';
import { FixedLayer } from '../../utility/FixedLayer/index.native';
import { Text } from '../Text/index.native';
import { layOut } from '../../../platform/__tests__/laid-out';

const LOOK = ['color', 'fontSize', 'lineHeight', 'fontWeight', 'letterSpacing', 'fontFamily'] as const;
/** What the element writes itself: a cell is a box, so a device has nothing to nest these from. */
const writtenOn = (element: HTMLElement): string[] => LOOK.map((part) => element.style[part]);

/** One row: the words drawn by the caller, beside a string among a caller's elements, which the table draws in the cell's type. */
function drawTable(density: 'compact' | 'comfortable', words: React.ReactNode): void {
  render(
    <Table
      density={density}
      columns={[
        { key: 'name', label: 'Name', render: () => <>{words}</> },
        { key: 'plain', label: 'Plain', render: () => <>plain words<View /></> },
      ]}
      data={[{ name: 'a', plain: 'b' }]}
      emptyText="No names"
    />,
  );
}

describe('InlineText in a cell (native)', () => {
  const error = vi.spyOn(console, 'error');
  beforeEach(() => error.mockClear());
  // React Native throws on a string straight in a box; its web twin reports one.
  afterEach(() => expect(error).not.toHaveBeenCalled());

  it.each(['compact', 'comfortable'] as const)("takes the type of a %s table's cell", (density) => {
    drawTable(density, <InlineText dataTestId="text">Lamp</InlineText>);
    const written = writtenOn(screen.getByTestId('text'));
    expect(written).toEqual(writtenOn(screen.getByText('plain words')));
    expect(written[1]).not.toBe('');
  });

  it('is drawn at another size in another density, so the cell decides and not a default', () => {
    drawTable('compact', <InlineText dataTestId="text">Lamp</InlineText>);
    const compact = screen.getByTestId('text').style.fontSize;
    screen.getByTestId('text').remove();
    drawTable('comfortable', <InlineText dataTestId="text">Lamp</InlineText>);
    expect(screen.getByTestId('text').style.fontSize).not.toBe(compact);
  });

  it('keeps what it is given over the cell', () => {
    drawTable('compact', <InlineText size="lg" weight="bold" color="danger" dataTestId="text">Lamp</InlineText>);
    render(<Text size="lg" weight="bold" color="danger" dataTestId="own">Lamp</Text>);
    const look = (id: string): string[] => {
      const { color, fontSize, lineHeight, fontWeight } = screen.getByTestId(id).style;
      return [color, fontSize, lineHeight, fontWeight];
    };
    expect(look('text')).toEqual(look('own'));
  });

  it('takes the look of a text in the cell before the cell own', () => {
    drawTable('compact', <Text size="lg">Out <InlineText dataTestId="text">in</InlineText></Text>);
    expect(writtenOn(screen.getByTestId('text'))).toEqual(['', '', '', '', '', '']);
  });

  it.each([
    ['a modal', (words: React.ReactNode) => <Modal open onClose={() => undefined}>{words}</Modal>],
    ['a layer over the page', (words: React.ReactNode) => <FixedLayer>{words}</FixedLayer>],
  ])('takes nothing from the cell in %s opened there', (_name, open) => {
    drawTable('compact', open(<InlineText dataTestId="text">Lamp</InlineText>));
    render(<InlineText dataTestId="own">Lamp</InlineText>);
    expect(writtenOn(screen.getByTestId('text'))).toEqual(writtenOn(screen.getByTestId('own')));
  });

  it("takes nothing from the cell in a context menu's row", () => {
    const layout = layOut({ width: 320, height: 500 }, { width: 200, height: 160 });
    const items = [{ id: 'edit', label: 'Edit', icon: <InlineText dataTestId="text">E</InlineText> }];
    drawTable('compact', <ContextMenu items={items}><Text dataTestId="row">Row</Text></ContextMenu>);
    fireEvent.contextMenu(screen.getByTestId('row'), { clientX: 40, clientY: 100 });
    render(<InlineText dataTestId="own">E</InlineText>);
    layout.undo();
    expect(screen.getByTestId('text').style.fontSize).toBe(screen.getByTestId('own').style.fontSize);
  });

  it('keeps the type of the cell in a layer that is drawn in the page', () => {
    drawTable('compact', <FixedLayer disablePortal><InlineText dataTestId="text">Lamp</InlineText></FixedLayer>);
    expect(writtenOn(screen.getByTestId('text'))).toEqual(writtenOn(screen.getByText('plain words')));
  });

  it("takes the type of a grid's cell", () => {
    render(
      <DataGrid
        columns={[
          { id: 'name', header: 'Name', accessor: () => 'a', cell: () => <InlineText dataTestId="text">Lamp</InlineText> },
          { id: 'plain', header: 'Plain', accessor: () => 'b', cell: () => <>plain words<View /></> },
        ]}
        rows={[{ id: 'a' }]}
        copy={EN_US_DATA_GRID_COPY}
        emptyText="Empty"
        testID="grid"
      />,
    );
    const grid = within(screen.getByTestId('grid'));
    expect(writtenOn(grid.getByTestId('text'))).toEqual(writtenOn(grid.getByText('plain words')));
  });
});
