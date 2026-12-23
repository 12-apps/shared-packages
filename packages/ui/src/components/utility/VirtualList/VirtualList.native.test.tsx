import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { InteractionManager, Text, View, type FlatListProps, type ViewStyle } from 'react-native';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { VirtualListItem } from './VirtualList.base';
import { nativeWidth, VirtualGrid, VirtualList, windowFor } from './VirtualList.native';

/** The props each `FlatList` was last rendered with, newest last. */
const flatLists = vi.hoisted(() => [] as Array<Record<string, unknown>>);
/** The reader's text size, which a browser does not have. */
const fontScaleOf = vi.hoisted(() => vi.fn(() => 1));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const FlatList = forwardRef<unknown, Record<string, unknown>>(function FlatList(props, ref) {
    flatLists.push(props);
    return createElement(native.FlatList as React.ElementType, { ...props, ref });
  });
  return { ...native, FlatList, useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: fontScaleOf() }) };
});

const readAt = (fontScale: number): void => void fontScaleOf.mockReturnValue(fontScale);

/** What the last `FlatList` was handed. */
const lastFlatList = () => flatLists[flatLists.length - 1] as unknown as FlatListProps<VirtualListItem>;

/** Where `FlatList` is told row `index` sits, without measuring it. */
const layoutOf = (index: number) => lastFlatList().getItemLayout?.(null, index);

/**
 * `onLayout` under react-native-web is read from one shared ResizeObserver and
 * the element's offset box, measured a tick later; jsdom lays nothing out, so
 * both are supplied (as in `FixedLayer.native.test.tsx`).
 */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 300 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterEach(() => readAt(1));

const itemsOf = (count: number, height?: (index: number) => number | undefined): VirtualListItem[] =>
  Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, height: height?.(index) }));

/** A row that shows its index and keeps the style it was handed, so the test can read both. */
function Row({ index, style }: { index: number; style: ViewStyle }) {
  return (
    <View testID={`row-${index}`} style={style}>
      <Text>Linha {index}</Text>
    </View>
  );
}

/**
 * FlatList renders its later batches from a timer (`updateCellsBatchingPeriod`,
 * 50 ms) that queues an InteractionManager task, and an unmount cancels the task
 * but not the timer. Let the last ones run while jsdom still has a window, or one
 * fires after the file's environment is torn down ("TaskQueue: Error with task :
 * window is not defined").
 */
afterAll(async () => {
  vi.unstubAllGlobals();
  // Each round outlasts one batching period, and a busy machine can stretch any of them.
  for (let round = 0; round < 5; round += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 60));
    await new Promise<void>((resolve) => {
      InteractionManager.runAfterInteractions(() => setTimeout(resolve, 0));
    });
  }
});

const mountedRows = () => screen.queryAllByTestId(/^row-\d+$/).map((row) => row.getAttribute('data-testid'));

describe('VirtualList (native)', () => {
  it('is a named list of the viewport height, its first render the rows in view plus overscan', () => {
    render(
      <VirtualList
        data-testid="list"
        aria-label="Pedidos"
        items={itemsOf(100)}
        height={200}
        itemHeight={40}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );

    const list = screen.getByTestId('list');
    expect(list).toHaveAttribute('role', 'list');
    expect(list).toHaveAttribute('aria-label', 'Pedidos');
    expect(list.style.height).toBe('200px');
    expect(list.style.width).toBe('100%');
    // 5 rows start inside 200 px of 40 px rows, plus the default overscan of 5.
    expect(mountedRows()).toHaveLength(10);
    expect(mountedRows()[0]).toBe('row-0');
  });

  it('hands renderItem only the row size, never a position', () => {
    const seen: ViewStyle[] = [];
    render(
      <VirtualList
        items={itemsOf(3)}
        height={200}
        itemHeight={48}
        renderItem={({ item, index, style }) => {
          seen.push(style);
          return <Row key={item.id} index={index} style={style} />;
        }}
      />,
    );

    expect(seen[0]).toEqual({ width: '100%', height: 48 });
    expect(screen.getByTestId('row-0').style.height).toBe('48px');
    expect(screen.getByTestId('row-0').style.position).not.toBe('absolute');
  });

  it('defaults an unsized row to 40', () => {
    render(
      <VirtualList
        items={itemsOf(2)}
        height={100}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );
    expect(screen.getByTestId('row-1').style.height).toBe('40px');
  });

  it.each([
    [0, 5],
    [2, 7],
    [5, 10],
  ])('with overscan %i draws %i rows first', (overscan, rows) => {
    render(
      <VirtualList
        items={itemsOf(100)}
        height={200}
        itemHeight={40}
        overscan={overscan}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );
    expect(mountedRows()).toHaveLength(rows);
  });

  it('sizes each variable row from its own height, else the estimate, and counts the start row once', () => {
    const heights = [100, 50, undefined, 70];
    render(
      <VirtualList
        variant="variable"
        items={itemsOf(20, (index) => heights[index])}
        height={160}
        estimatedItemHeight={30}
        overscan={0}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );

    expect(screen.getByTestId('row-0').style.height).toBe('100px');
    expect(screen.getByTestId('row-1').style.height).toBe('50px');
    expect(screen.getByTestId('row-2').style.height).toBe('30px');
    // Rows start at 0, 100 and 150 inside 160; the next starts at 180.
    expect(mountedRows()).toEqual(['row-0', 'row-1', 'row-2']);
  });

  it('reports the vertical scroll offset to onScroll', () => {
    const onScroll = vi.fn();
    render(
      <VirtualList
        data-testid="list"
        items={itemsOf(100)}
        height={200}
        onScroll={onScroll}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );

    fireEvent.scroll(screen.getByTestId('list'), { target: { scrollTop: 120 } });
    expect(onScroll).toHaveBeenCalledWith(120);
  });

  it('draws an empty list with no row and no crash', () => {
    const renderItem = vi.fn();
    render(<VirtualList data-testid="list" aria-label="Vazia" items={[]} height={200} renderItem={renderItem} />);

    expect(screen.getByTestId('list')).toHaveAttribute('role', 'list');
    expect(renderItem).not.toHaveBeenCalled();
    expect(mountedRows()).toHaveLength(0);
  });

  it('lets style win on the outer list and reads every test id spelling', () => {
    render(
      <VirtualList
        dataTestId="spelled"
        items={itemsOf(1)}
        height={200}
        width={240}
        style={{ height: 120 }}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );
    const list = screen.getByTestId('spelled');
    expect(list.style.height).toBe('120px');
    expect(list.style.width).toBe('240px');
  });

  it('wraps a long pt-BR row inside its width', () => {
    const longText =
      'Pedido com uma observação muito comprida do cliente pedindo para trocar a batata por salada e caprichar no molho';
    render(
      <VirtualList
        items={itemsOf(1)}
        height={200}
        width={320}
        itemHeight={80}
        renderItem={({ item, style }) => (
          <View key={item.id} style={style} testID="long-row">
            <Text>{longText}</Text>
          </View>
        )}
      />,
    );
    expect(screen.getByTestId('long-row')).toHaveTextContent(longText);
    expect(screen.getByTestId('long-row').style.width).toBe('100%');
  });

  it('tells FlatList where each fixed row sits, so it never measures one, and throttles scroll to a frame', () => {
    render(<VirtualList items={itemsOf(100)} height={200} itemHeight={40} renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />} />);

    expect(layoutOf(0)).toEqual({ length: 40, offset: 0, index: 0 });
    expect(layoutOf(3)).toEqual({ length: 40, offset: 120, index: 3 });
    expect(lastFlatList().scrollEventThrottle).toBe(16);
  });

  it('places each variable row at the running sum of the rows above it', () => {
    const heights = [100, 50, undefined, 70];
    render(
      <VirtualList
        variant="variable"
        items={itemsOf(20, (index) => heights[index])}
        height={160}
        estimatedItemHeight={30}
        renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />}
      />,
    );

    expect(layoutOf(1)).toEqual({ length: 50, offset: 100, index: 1 });
    expect(layoutOf(2)).toEqual({ length: 30, offset: 150, index: 2 });
    expect(layoutOf(3)).toEqual({ length: 70, offset: 180, index: 3 });
  });

  it('grows the list, its rows and their layout with the reader font scale', () => {
    readAt(1.5);
    render(<VirtualList data-testid="list" items={itemsOf(100)} height={200} itemHeight={40} renderItem={({ item, index, style }) => <Row key={item.id} index={index} style={style} />} />);

    expect(screen.getByTestId('list').style.height).toBe('300px');
    expect(screen.getByTestId('row-0').style.height).toBe('60px');
    expect(layoutOf(2)).toEqual({ length: 60, offset: 120, index: 2 });
  });
});

describe('VirtualGrid (native)', () => {
  const cell = ({
    item,
    index,
    columnIndex,
    rowIndex,
    style,
  }: {
    item: VirtualListItem;
    index: number;
    columnIndex: number;
    rowIndex: number;
    style: ViewStyle;
  }) => (
    <View key={item.id} testID={`row-${index}`} style={style}>
      <Text>{`${rowIndex}:${columnIndex}`}</Text>
    </View>
  );

  it('is a named grid that places items in columns and hands each cell its row and column', () => {
    render(
      <VirtualGrid
        data-testid="grid"
        aria-label="Produtos"
        items={itemsOf(7)}
        height={300}
        columnCount={3}
        rowHeight={50}
        columnWidth={80}
        renderItem={cell}
      />,
    );

    const grid = screen.getByTestId('grid');
    expect(grid).toHaveAttribute('role', 'grid');
    expect(grid).toHaveAttribute('aria-label', 'Produtos');
    expect(screen.getByTestId('row-0')).toHaveTextContent('0:0');
    expect(screen.getByTestId('row-4')).toHaveTextContent('1:1');
    expect(screen.getByTestId('row-6')).toHaveTextContent('2:0');
    expect(screen.getByTestId('row-4').style.width).toBe('80px');
    expect(screen.getByTestId('row-4').style.height).toBe('50px');
    // Two cells of the same row share a parent; the next row has another.
    expect(screen.getByTestId('row-0').parentElement).toBe(screen.getByTestId('row-2').parentElement);
    expect(screen.getByTestId('row-0').parentElement).not.toBe(screen.getByTestId('row-3').parentElement);
  });

  it('puts the gap between columns and between rows', () => {
    const { container } = render(
      <VirtualGrid
        items={itemsOf(6)}
        height={300}
        columnCount={3}
        rowHeight={50}
        columnWidth={80}
        gap={8}
        renderItem={cell}
      />,
    );

    const firstRow = screen.getByTestId('row-0').parentElement as HTMLElement;
    expect(firstRow.style.columnGap || firstRow.style.gap).toBe('8px');
    const separators = Array.from(container.querySelectorAll<HTMLElement>('div')).filter(
      (div) => div.style.height === '8px' && div.childElementCount === 0,
    );
    expect(separators).toHaveLength(1);
  });

  it('shares a design-px width among the columns when no columnWidth is set', () => {
    render(<VirtualGrid items={itemsOf(3)} height={300} width={320} columnCount={3} rowHeight={50} gap={10} renderItem={cell} />);
    expect(screen.getByTestId('row-0').style.width).toBe('100px');
  });

  it('draws the rows in view plus overscan first', () => {
    render(
      <VirtualGrid
        items={itemsOf(300)}
        height={200}
        columnCount={3}
        rowHeight={50}
        columnWidth={80}
        overscan={1}
        renderItem={cell}
      />,
    );
    // 4 rows start inside 200 px of 50 px rows, plus 1 overscan: 5 rows of 3.
    expect(mountedRows()).toHaveLength(15);
  });

  it('reports both scroll offsets to onScroll', () => {
    const onScroll = vi.fn();
    render(
      <VirtualGrid
        data-testid="grid"
        items={itemsOf(60)}
        height={200}
        columnCount={3}
        rowHeight={50}
        onScroll={onScroll}
        renderItem={cell}
      />,
    );
    fireEvent.scroll(screen.getByTestId('grid'), { target: { scrollTop: 150, scrollLeft: 0 } });
    expect(onScroll).toHaveBeenCalledWith(150, 0);
  });

  it('draws an empty grid with no cell', () => {
    const renderItem = vi.fn();
    render(<VirtualGrid data-testid="grid" items={[]} height={200} columnCount={3} rowHeight={50} renderItem={renderItem} />);
    expect(screen.getByTestId('grid')).toHaveAttribute('role', 'grid');
    expect(renderItem).not.toHaveBeenCalled();
  });

  it('tells FlatList each grid row pitch, the gap below every row but the last, and throttles scroll', () => {
    render(<VirtualGrid items={itemsOf(7)} height={300} columnCount={3} rowHeight={50} columnWidth={80} gap={8} renderItem={cell} />);

    expect(layoutOf(0)).toEqual({ length: 58, offset: 0, index: 0 });
    expect(layoutOf(1)).toEqual({ length: 58, offset: 58, index: 1 });
    expect(layoutOf(2)).toEqual({ length: 50, offset: 116, index: 2 });
    expect(lastFlatList().scrollEventThrottle).toBe(16);
  });

  it('grows the grid, its cells, its gap and their layout with the reader font scale', () => {
    readAt(1.5);
    render(
      <VirtualGrid
        data-testid="grid"
        items={itemsOf(7)}
        height={200}
        columnCount={3}
        rowHeight={50}
        columnWidth={80}
        gap={8}
        renderItem={cell}
      />,
    );

    expect(screen.getByTestId('grid').style.height).toBe('300px');
    expect(screen.getByTestId('row-0').style.width).toBe('120px');
    expect(screen.getByTestId('row-0').style.height).toBe('75px');
    expect(layoutOf(1)).toEqual({ length: 87, offset: 87, index: 1 });
  });

  it('shares any design-px width, not a fixed one, among the columns', () => {
    render(<VirtualGrid items={itemsOf(2)} height={300} width={230} columnCount={2} rowHeight={50} gap={5} renderItem={cell} />);
    expect(screen.getByTestId('row-0').style.width).toBe('112.5px');
  });

  it('shares the measured width among the columns once the grid is laid out', async () => {
    render(<VirtualGrid data-testid="grid" items={itemsOf(3)} height={300} columnCount={3} rowHeight={50} gap={10} renderItem={cell} />);

    // Before the first layout the columns share the 300 design-px fallback.
    expect(screen.getByTestId('row-0').style.width).toBe(`${280 / 3}px`);
    layOut(screen.getByTestId('grid'), 320);
    await waitFor(() => expect(screen.getByTestId('row-0').style.width).toBe('100px'));
    layOut(screen.getByTestId('grid'), 650);
    await waitFor(() => expect(screen.getByTestId('row-0').style.width).toBe('210px'));
  });

  it('draws one column with no column wrapper, which FlatList refuses for a single column', () => {
    render(<VirtualGrid items={itemsOf(3)} height={300} width={320} columnCount={1} rowHeight={50} gap={8} renderItem={cell} />);

    expect(lastFlatList().columnWrapperStyle).toBeUndefined();
    expect(screen.getByTestId('row-0').style.width).toBe('320px');
    expect(screen.getByTestId('row-0').parentElement).not.toBe(screen.getByTestId('row-1').parentElement);
  });

  it('takes a new column count on a mounted grid', () => {
    const grid = (columnCount: number) => (
      <VirtualGrid items={itemsOf(6)} height={300} columnCount={columnCount} rowHeight={50} columnWidth={80} renderItem={cell} />
    );
    const { rerender } = render(grid(3));
    rerender(grid(2));

    expect(lastFlatList().numColumns).toBe(2);
    expect(screen.getByTestId('row-0').parentElement).toBe(screen.getByTestId('row-1').parentElement);
    expect(screen.getByTestId('row-0').parentElement).not.toBe(screen.getByTestId('row-2').parentElement);
    expect(screen.getByTestId('row-3')).toHaveTextContent('1:1');
  });
});

describe('nativeWidth', () => {
  it.each([
    [0.5, 1, '50%'],
    [1, 1, '100%'],
    [320, 1, 320],
    [320, 1.5, 480],
    ['80%', 1, '80%'],
    ['120px', 2, 120],
    ['20rem', 1, undefined],
  ] as const)('reads %s at font scale %s as %s', (width, scale, expected) => {
    expect(nativeWidth(width, scale)).toBe(expected);
  });
});

describe('windowFor', () => {
  it('turns overscan rows into viewport lengths on each side', () => {
    expect(windowFor(200, 5, 40, 5)).toEqual({ initialNumToRender: 10, maxToRenderPerBatch: 10, windowSize: 3 });
    expect(windowFor(200, 5, 40, 0)).toEqual({ initialNumToRender: 5, maxToRenderPerBatch: 5, windowSize: 1 });
  });

  it('draws at least one row and never a negative window', () => {
    expect(windowFor(0, 0, 40, -2)).toEqual({ initialNumToRender: 1, maxToRenderPerBatch: 1, windowSize: 1 });
  });
});
