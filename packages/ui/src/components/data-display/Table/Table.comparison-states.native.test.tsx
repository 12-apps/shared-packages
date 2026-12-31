/**
 * The native `Table` as a comparison, in the states it passes through
 * (FUT-9402): cells whose `render` draws their words, a header that draws
 * nothing, a table that loads, one drawn again with other sections, and one
 * that scrolls sideways or down. jsdom lays nothing out, so the table's width
 * is handed to the `onLayout` it was drawn with, and its offset to `onScroll`.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DataGrid } from '../DataGrid/DataGrid.native';

import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { Table } from './Table.native';
import type { ColumnConfig, TableProps, TableSection, TableVerticalAlign } from './index.native';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Heading } from '../../typography/Heading/Heading.native';
import { InlineText } from '../../typography/InlineText/InlineText.native';
import { KeepTogether } from '../../typography/KeepTogether/KeepTogether.native';
import { Paragraph } from '../../typography/Paragraph/Paragraph.native';
import { Text } from '../../typography/Text/Text.native';

type Handler = (event: { nativeEvent: Record<string, unknown> }) => void;

/** The platform the table believes it runs on: a browser unless a test says a phone. */
const platform = vi.hoisted(() => ({ os: 'web' }));
const drawn = vi.hoisted(() => ({ onLayout: undefined as unknown, sideways: {} as Record<string, unknown> }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  return {
    ...actual,
    Platform: new Proxy(actual.Platform, {
      get: (target, key) => (key === 'OS' ? platform.os : Reflect.get(target, key)),
    }),
    View: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'table') drawn.onLayout = props.onLayout;
      return createElement(actual.View as React.ElementType, { ...props, ref });
    }),
    ScrollView: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.horizontal) drawn.sideways = props;
      return createElement(actual.ScrollView as React.ElementType, { ...props, ref });
    }),
  };
});

afterEach(() => {
  platform.os = 'web';
  drawn.onLayout = undefined;
  drawn.sideways = {};
});

/** Makes the table believe it runs on a phone; `afterEach` puts it back in a browser. */
function runOnDevice() {
  platform.os = 'ios';
}

const theme = createUiTheme();
const factor = theme.density.factor;

const COLUMNS: ColumnConfig[] = [
  { key: 'part', label: 'Part' },
  { key: 'small', label: 'Small' },
  { key: 'large', label: 'Large' },
];
const drawer = { id: 'a', part: 'Drawer', small: 1, large: 2 };
const shelf = { id: 'b', part: 'Shelf', small: 3, large: 4 };

const table = (props: Partial<TableProps>) => (
  <UiProvider theme={theme}>
    <Table emptyText="No parts" columns={COLUMNS} data={[drawer, shelf]} {...props} />
  </UiProvider>
);
const draw = (props: Partial<TableProps> = {}) => {
  const view = render(table(props));
  return { ...view, again: (next: Partial<TableProps>) => view.rerender(table(next)) };
};

/** The columns with `key` given more config. */
const withColumn = (key: string, more: Partial<ColumnConfig>): ColumnConfig[] =>
  COLUMNS.map(column => (column.key === key ? { ...column, ...more } : column));

const childrenOf = (element: Element): HTMLElement[] => Array.from(element.children) as HTMLElement[];
const cellsOf = (testID: string) => childrenOf(screen.getByTestId(testID));
const namesOf = (testID: string) => cellsOf(testID).map(cell => cell.getAttribute('aria-label'));
const styleOf = (element: Element) => window.getComputedStyle(element);

const asColour = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.backgroundColor = value;
  return probe.style.backgroundColor;
};
const HOVER = asColour(theme.palette.action.hover);
const isShaded = (element: Element) => styleOf(element).backgroundColor === HOVER;

const measure = (width: number) =>
  act(() => (drawn.onLayout as Handler)({ nativeEvent: { layout: { width, height: 400 } } }));
const scrollTo = (x: number) =>
  act(() => (drawn.sideways.onScroll as Handler)({ nativeEvent: { contentOffset: { x, y: 0 } } }));

/** The name a device gives the second column's cell when it draws `content`. */
const nameWhenDrawing = (content: React.ReactNode) => {
  draw({ data: [drawer], columns: withColumn('small', { render: () => content }) });
  return namesOf('table-row-0')[1];
};

describe('native Table cells that render their words, on a device', () => {
  it('names each by the row, the column and the words, the row\'s own words rendered too', () => {
    runOnDevice();
    draw({
      data: [drawer],
      columns: [
        { key: 'part', label: 'Part', rowHeader: true, render: value => <Text wrapAnywhere>{String(value)}</Text> },
        { key: 'small', label: 'Small', render: value => <Text>{String(value)} units</Text> },
        { key: 'large', label: 'Large', cellLabel: () => 'Included', render: () => <Icon name="Check" /> },
      ],
    });
    expect(namesOf('table-row-0')).toEqual(['Part, Drawer', 'Drawer, Small, 1 units', 'Drawer, Large, Included']);
  });

  it('reads what boxes hold in order, a labelled icon and a text\'s own label with it', () => {
    runOnDevice();
    const name = nameWhenDrawing(
      <Stack>
        <Box direction="row">
          <Icon name="Check" label="Yes" />
          <Text>up to</Text>
        </Box>
        <Text aria-label="ten">10</Text>
      </Stack>,
    );
    expect(name).toBe('Small, Yes up to ten');
  });

  it.each<[string, React.ReactNode, string]>([
    ['a text in pieces, as written', <Text key="x">{10}%</Text>, 'Small, 10%'],
    ['a text with a piece held together', <Text key="x"><KeepTogether>Ana Lima</KeepTogether> sold</Text>, 'Small, Ana Lima sold'],
    ['a heading', <Heading key="x">Ten</Heading>, 'Small, Ten'],
    ['a paragraph', <Paragraph key="x">Ten</Paragraph>, 'Small, Ten'],
    ['words in the look around them', <InlineText key="x">Ten</InlineText>, 'Small, Ten'],
    ['a plain view and text', <View key="x"><RNText>Ten</RNText></View>, 'Small, Ten'],
    ['a text\'s native label', <Text key="x" accessibilityLabel="ten dollars">$10</Text>, 'Small, ten dollars'],
    ['a box\'s native label', <Box key="x" accessibilityLabel="4 of 5"><Text>****</Text></Box>, 'Small, 4 of 5'],
    ['the web\'s label before the native one', <Text key="x" aria-label="ten" accessibilityLabel="10">$10</Text>, 'Small, ten'],
    ['a box that is one element already', <Box key="x" accessible><Text>Ten</Text></Box>, 'Small, Ten'],
    ['a heading by its role', <RNText key="x" role="heading" aria-level={3}>Ten</RNText>, 'Small, Ten'],
    ['a text by its native role', <RNText key="x" accessibilityRole="text">Ten</RNText>, 'Small, Ten'],
    ['a text left to the platform', <RNText key="x" importantForAccessibility="auto">Ten</RNText>, 'Small, Ten'],
    ['a text that matters to a reader', <RNText key="x" importantForAccessibility="yes">Ten</RNText>, 'Small, Ten'],
    ['a prop that was left out', <RNText key="x" accessibilityHint={undefined}>Ten</RNText>, 'Small, Ten'],
    ['a box that wraps in a narrow container', <Box key="x" below={{ width: 200, wrap: true }}><Text>Ten</Text></Box>, 'Small, Ten'],
    ['a box that is only faded', <Box key="x" opacity={0.5}><Text>Ten</Text></Box>, 'Small, Ten'],
    ['a box that only measures itself', <View key="x" onLayout={() => undefined}><Text>Ten</Text></View>, 'Small, Ten'],
  ])('reads %s', (_what, content, name) => {
    runOnDevice();
    expect(nameWhenDrawing(content)).toBe(name);
  });

  it.each<[string, 'ios' | 'android', object, string]>([
    ['aria-hidden', 'ios', { 'aria-hidden': true }, 'Small, New'],
    ['inert', 'ios', { inert: true, opacity: 0 }, 'Small, New'],
    ['accessibilityElementsHidden', 'ios', { accessibilityElementsHidden: true }, 'Small, New'],
    ['accessibilityElementsHidden, which Android does not read', 'android', { accessibilityElementsHidden: true }, 'Small, New Gone'],
    ['no-hide-descendants', 'android', { importantForAccessibility: 'no-hide-descendants' }, 'Small, New'],
    ['no-hide-descendants, which iOS does not read', 'ios', { importantForAccessibility: 'no-hide-descendants' }, 'Small, New Gone'],
    ['aria-hidden set to false', 'ios', { 'aria-hidden': false }, 'Small, New Gone'],
  ])('leaves out only what a reader cannot reach: %s, on %s', (_what, os, props, name) => {
    platform.os = os;
    expect(nameWhenDrawing([<Text key="a">New</Text>, <Box key="b" {...props}><Text>Gone</Text></Box>])).toBe(name);
  });

  it.each<[string, object]>([
    ['is not laid out', { style: [{ display: 'none' }] }],
    ['is see-through by its style', { style: { opacity: 0 } }],
    ['is see-through by its prop', { opacity: 0 }],
    ['leaves in a narrow container', { below: { width: 200, hidden: true } }],
    ['shows only in a narrow container', { below: [{ width: 200, show: true }] }],
    ['is named by another element', { accessibilityLabelledBy: 'price' }],
    ['is named by another element, the web\'s way', { 'aria-labelledby': 'price' }],
    ['has a hint', { accessibilityHint: 'Per month' }],
    ['has a state', { accessibilityState: { selected: true } }],
    ['has a state, the web\'s way', { 'aria-checked': false }],
    ['has a value', { accessibilityValue: { text: 'Half' } }],
    ['tells its changes', { accessibilityLiveRegion: 'polite' }],
    ['offers actions', { accessibilityActions: [{ name: 'more' }] }],
    ['is spoken in another language', { accessibilityLanguage: 'fr' }],
    ['is a control by its role', { role: 'button' }],
    ['is a control by its native role', { accessibilityRole: 'link' }],
    ['is no element of its own', { accessible: false }],
    ['is passed over by a reader', { importantForAccessibility: 'no' }],
    ['a reader is told to stop at', { screenReaderFocusable: true }],
    ['is disabled', { disabled: true }],
    ['makes links of its words', { dataDetectorType: 'link' }],
  ])('gives no name to a cell with an element that %s', (_what, props) => {
    runOnDevice();
    const Any = Box as React.ComponentType<Record<string, unknown>>;
    expect(nameWhenDrawing(<Any {...props}><Text>Ten</Text></Any>)).toBeNull();
  });

  it.each([
    ['a button', <button key="x" type="button">More</button>],
    ['a text that can be pressed', <Text key="x" onPress={() => undefined}>More</Text>],
    ['a button inside a box', <Box key="x"><Text>Ten</Text><button type="button">More</button></Box>],
    ['a labelled box with a button in it', <Box key="x" aria-label="Ten"><button type="button">More</button></Box>],
    ['a natively labelled box with a button in it', <Box key="x" accessibilityLabel="Ten"><button type="button">More</button></Box>],
    ['a stack with something drawn between its children', <Stack key="x" divider={<Text>or</Text>}><Text>1</Text><Text>2</Text></Stack>],
    ['a mark with no label', <Icon key="x" name="Check" />],
  ])('gives %s no name, so it stays as it is', (_what, content) => {
    runOnDevice();
    expect(nameWhenDrawing(content)).toBeNull();
  });

  it('names a DataGrid cell the same way', () => {
    runOnDevice();
    render(
      <UiProvider theme={theme}>
        <DataGrid
          rows={[drawer]}
          columns={[{ id: 'part', header: 'Part', accessor: 'part', cell: () => <Text>Tall drawer</Text> }]}
          emptyText="No parts"
          copy={EN_US_DATA_GRID_COPY}
        />
      </UiProvider>,
    );
    expect(screen.getByTestId('datagrid-cell-0-part').getAttribute('aria-label')).toBe('Part, Tall drawer');
  });

  it('counts a table as a comparison for a cellLabel alone', () => {
    runOnDevice();
    draw({ data: [{ ...drawer, small: '' }], columns: withColumn('large', { cellLabel: () => 'Included' }) });
    expect(namesOf('table-row-0')).toEqual(['Part, Drawer', 'Small', 'Large, Included']);
  });
});

describe('native Table header', () => {
  /** The header's words, and the name it is given. */
  const smallHeader = () => {
    const header = screen.getByTestId('table-header-small');
    return [header.textContent, header.getAttribute('aria-label')];
  };

  it.each([false, true, '', null])('draws the label for a header of %j, and names nothing twice', (header) => {
    draw({ columns: withColumn('small', { header }) });
    expect(smallHeader()).toEqual(['Small', null]);
  });

  it('draws a header of 0, named by the label', () => {
    draw({ columns: withColumn('small', { header: 0 }) });
    expect(smallHeader()).toEqual(['0', 'Small']);
  });

  it('holds a header of its own to its column, and leaves the others as they were', () => {
    draw({ columns: withColumn('small', { header: <Text>S</Text> }) });
    const shrinks = cellsOf('table-header').map(cell => styleOf(childrenOf(cell)[0] as Element).flexShrink);
    expect(shrinks).toEqual(['', '1', '']);
  });
});

describe('native Table column looks', () => {
  it.each<[TableVerticalAlign | undefined, string]>([[undefined, 'center'], ['top', 'flex-start']])(
    'places a shaded column\'s content for verticalAlign %s at %s',
    (verticalAlign, place) => {
      draw({ columns: withColumn('small', { shaded: true, verticalAlign }) });
      expect(styleOf(cellsOf('table-row-0')[1] as Element).alignItems).toBe(place);
    },
  );

  it('shades the column\'s loading cells, past the checkbox column', () => {
    draw({ loading: true, selectable: true, columns: withColumn('small', { shaded: true }) });
    const rows = childrenOf(screen.getByTestId('table-loading'));
    expect(rows.map(row => childrenOf(row).map(isShaded))).toEqual(rows.map(() => [false, false, true, false]));
  });
});

describe('native Table drawn again', () => {
  const inside: TableSection = { key: 'inside', title: 'Inside', data: [drawer] };

  it('selects the rows of the sections it was given last, and is empty when they are', () => {
    const onSelectionChange = vi.fn();
    const { again } = draw({ data: undefined, sections: [inside], selectable: true, onSelectionChange });
    again({ data: undefined, sections: [inside, { key: 'outside', data: [shelf] }], selectable: true, onSelectionChange });
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenCalledWith(['a', 'b']);
    again({ data: undefined, sections: [{ ...inside, data: [] }] });
    expect(screen.getByText('No parts')).toBeTruthy();
  });

  it('names its rows by the rowTestId it was given last', () => {
    const { again } = draw({ rowTestId: row => `old-${String(row.id)}` });
    again({ rowTestId: row => `new-${String(row.id)}` });
    expect(screen.getAllByTestId(/^(old|new)-/).map(row => row.getAttribute('data-testid'))).toEqual(['new-a', 'new-b']);
  });
});

describe('native Table sections in a scroller', () => {
  const sections: TableSection[] = [{ key: 'inside', title: 'Inside', data: [drawer, shelf] }];
  const wide = COLUMNS.map(column => ({ ...column, width: 200 / factor }));
  /** What the heading's cell holds: the part that moves. */
  const moving = () => childrenOf(within(screen.getByTestId('table-section-inside')).getByRole('columnheader'))[0] as HTMLElement;
  const place = () => [moving().style.width, moving().style.transform];
  const shown = `${390 - 2 * TABLE_DENSITY_METRICS.normal.cellPadding[1] * factor}px`;

  it('holds the heading in the width on screen while the rows scroll sideways, and past neither end', () => {
    draw({ data: undefined, sections, columns: wide });
    measure(390);
    expect(place()).toEqual([shown, 'translateX(0px)']);
    scrollTo(120);
    expect(place()).toEqual([shown, 'translateX(120px)']);
    scrollTo(-40);
    expect(place()).toEqual([shown, 'translateX(0px)']);
    scrollTo(900);
    expect(place()).toEqual([shown, 'translateX(210px)']);
  });

  it('keeps the heading in the width on screen when the screen turns and sends no scroll', () => {
    draw({ data: undefined, sections, columns: wide });
    measure(390);
    scrollTo(210);
    measure(500);
    expect(place()[1]).toBe('translateX(100px)');
    // Back again, the rows stay where the wider screen left them.
    measure(390);
    expect(place()).toEqual([shown, 'translateX(100px)']);
    measure(900);
    expect(place()).toEqual(['', '']);
    measure(390);
    expect(place()).toEqual([shown, 'translateX(0px)']);
  });

  it('leaves the heading as it is in a table that fits', () => {
    draw({ data: undefined, sections });
    measure(900);
    expect(place()).toEqual(['', '']);
  });

  it('follows the offset only for a table with sections', () => {
    draw({ columns: wide });
    expect([drawn.sideways.onScroll, drawn.sideways.scrollEventThrottle]).toEqual([undefined, undefined]);
  });

  it('keeps the header above the rows\' scroller under virtualScrolling', () => {
    draw({ data: undefined, sections, virtualScrolling: true, containerHeight: 200 });
    const scroller = screen.getByTestId('table-rows');
    expect(scroller.previousElementSibling).toBe(screen.getByTestId('table-header'));
    expect((scroller.parentElement as HTMLElement).style.height).toBe(`${200 * factor}px`);
    expect(within(scroller).getAllByTestId(/^table-row-\d+$/)).toHaveLength(2);
  });

  it.each<[string, Partial<TableProps>]>([
    ['a percent height', { virtualScrolling: true, containerHeight: '50%' }],
    ['a containerHeight alone', { containerHeight: 200 }],
    ['no sections and no rows', { sections: undefined, data: [], virtualScrolling: true, containerHeight: 200 }],
  ])('leaves the header in the scroller with %s', (_what, props) => {
    draw({ data: undefined, sections, ...props });
    expect(within(screen.getByTestId('table-rows')).getByTestId('table-header')).toBeTruthy();
  });
});
