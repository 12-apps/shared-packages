import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ListColumns } from './List.base';
import { List } from './List.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * A layout engine for one row: jsdom lays nothing out, so each cell's content
 * has the width it would have in the row as drawn at that moment, and, as in a
 * browser, only a width that changed is told to `onLayout`.
 */
interface Content {
  /** On one line, in a column of its own. */
  aligned: number;
  /** One under another, inside a list this wide. */
  stacked: (list: number) => number;
}

interface Page {
  list: number;
  contents: Record<string, Content>;
  /** The width each view was last told. */
  told: Map<Element, number>;
  /** Whether a layout is told before a view asked for its size answers. */
  early: boolean;
  /** Whether each view's layout is told alone, as a device may, so a late one is of a row already drawn anew. */
  apart: boolean;
}

/** react-native-web makes one observer for every view, once. */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const direction = () => window.getComputedStyle(screen.getByTestId('row')).flexDirection;
const contentOf = (id: string) => screen.getByTestId(id).firstElementChild as HTMLElement;

function widthOf(page: Page, element: Element): number {
  if (element === screen.queryByTestId('list')) return page.list;
  const id = Object.keys(page.contents).find((name) => contentOf(name) === element);
  const content = id === undefined ? undefined : page.contents[id];
  if (!content) return 0;
  return direction() === 'row' ? content.aligned : content.stacked(page.list);
}

/** Calls a view's `onLayout` at once, through the handler react-native-web keeps on its element. */
const tell = (view: Element, width: number) =>
  (view as unknown as { __reactLayoutHandler: (event: unknown) => void }).__reactLayoutHandler({ nativeEvent: { layout: { width, height: 40 } } });

/** Lays out until nothing changes; the directions the row was drawn in, and `settled: false` for a layout that never rests. */
function layOut(page: Page, { onFlip, rest = 1000 }: { onFlip?: () => void; rest?: number } = {}): { drawn: string[]; settled: boolean } {
  const drawn = [direction()];
  const draw = (change: () => void) => {
    act(change);
    if (direction() === drawn[drawn.length - 1]) return;
    drawn.push(direction());
    onFlip?.();
  };
  for (let pass = 0; pass < 40; pass += 1) {
    const views = [screen.getByTestId('list'), ...Object.keys(page.contents).map(contentOf)];
    const changed = views.filter((view) => page.told.get(view) !== widthOf(page, view));
    if (changed.length === 0) {
      // At rest, so what comes next comes later.
      draw(() => vi.advanceTimersByTime(rest));
      return { drawn, settled: true };
    }
    changed.forEach((view) => page.told.set(view, widthOf(page, view)));
    if (page.apart) {
      const laidOut = changed.map((view) => ({ view, width: widthOf(page, view) }));
      laidOut.forEach(({ view, width }) => draw(() => tell(view, width)));
      continue;
    }
    draw(() => {
      layout.notify?.(changed.map((target) => ({ target }) as unknown as ResizeObserverEntry), {} as ResizeObserver);
      // react-native-web measures in a timer of its own.
      vi.advanceTimersByTime(1);
    });
    // A device may tell a layout before it answers a view asked for its size.
    for (let told = 0; page.early && told < 2; told += 1) draw(() => views.forEach((view) => tell(view, widthOf(page, view))));
    // A view asked for its size by what that drew answers before anything else changes.
    draw(() => vi.advanceTimersByTime(1));
  }
  return { drawn, settled: false };
}

const words = (oneLine: number, longestLine = Infinity): Content => ({
  aligned: oneLine,
  stacked: (list) => (oneLine <= list ? oneLine : Math.min(list, longestLine)),
});

/** What a test may change of a page already on screen, in one render. */
interface Change {
  columns?: ListColumns;
  list?: number;
  contents?: Record<string, Content>;
}

/**
 * Puts the row on screen and lays it out. A cell's text names its content, so
 * `redraw` renders the changed cells again, as a new label does.
 */
function show(columns: ListColumns, list: number, contents: Record<string, Content>, { early = false, apart = false, scale }: { early?: boolean; apart?: boolean; scale?: number } = {}) {
  const shown: Page = { list, contents, told: new Map(), early, apart };
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function offsetWidth(this: HTMLElement) {
    return widthOf(shown, this);
  });
  const draw = (of: ListColumns) => (
    <List columns={of} dataTestId="list">
      <List.Item dataTestId="row">
        {of.tracks.map((track, index) => {
          const content = shown.contents[`cell-${index + 1}`];
          return track === 'auto' && content === undefined ? null : (
            <List.Cell key={index} column={index + 1} dataTestId={`cell-${index + 1}`}>
              <Text>{content?.aligned ?? 'x'}</Text>
            </List.Cell>
          );
        })}
      </List.Item>
    </List>
  );
  const { rerender } = render(draw(columns));
  // React Native's `measure` answers the size as transformed, its `onLayout` the size as laid out.
  for (const id of scale === undefined ? [] : Object.keys(contents)) {
    const view = contentOf(id) as unknown as { measure: (answer: (x: number, y: number, width: number) => void) => void };
    view.measure = (answer) => answer(0, 0, widthOf(shown, contentOf(id)) * (scale ?? 1));
  }
  const redraw = (next: Change = {}) => {
    shown.list = next.list ?? shown.list;
    shown.contents = { ...shown.contents, ...next.contents };
    rerender(draw(next.columns ?? columns));
  };
  return { page: shown, first: layOut(shown), redraw };
}

describe('List columns settle (native)', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each<[string, ListColumns, number, Record<string, Content>]>([
    ['a text as wide as the list once stacked', { tracks: ['auto'] }, 90, { 'cell-1': words(111) }],
    ['a sentence at 1280 from 640', { tracks: ['auto'], from: 640, gap: 1.5 }, 1280, { 'cell-1': words(4300) }],
    ['a second column no row fills', { tracks: ['auto', 'auto'] }, 390, { 'cell-1': words(2158) }],
    ['a text that reports its longest line, beside a share', { tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) }],
    // Not a text: narrower once stacked though it fits the list.
    ['a content narrower once stacked, beside a share', { tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': { aligned: 250, stacked: () => 120 }, 'cell-3': words(60) }],
  ])('settles stacked with %s', (_, columns, list, contents) => {
    const { first } = show(columns, list, contents);
    expect(first.settled).toBe(true);
    expect(first.drawn).toEqual(['column', 'row', 'column']);
  });

  it('settles where the layout is told before the view answers', () => {
    const { first } = show({ tracks: ['auto'] }, 90, { 'cell-1': words(111) }, { early: true });
    expect(first.settled).toBe(true);
    expect(first.drawn).toEqual(['column', 'row', 'column']);
  });

  it('follows in the columns a cell that gets as wide as it was stacked', () => {
    const { page } = show({ tracks: [1, 'auto'] }, 300, { 'cell-2': words(340, 120) });
    page.list = 600;
    layOut(page);
    expect(window.getComputedStyle(screen.getByTestId('cell-2')).minWidth).toBe('340px');
    page.contents['cell-2'] = words(120);
    layOut(page);
    expect(window.getComputedStyle(screen.getByTestId('cell-2')).minWidth).toBe('120px');
  });

  it('takes a width told twice for one', () => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) });
    page.contents['cell-3'] = words(280);
    page.contents['cell-2'] = words(80);
    layOut(page, { rest: 0 });
    act(() => tell(contentOf('cell-2'), 80));
    page.contents['cell-3'] = words(40);
    layOut(page, { rest: 0 });
    expect(direction()).toBe('row');
  });

  it('follows a stacked cell that changes and comes back to the width it had', () => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) });
    page.contents['cell-3'] = words(280);
    for (const width of [80, 120]) {
      page.contents['cell-2'] = words(width);
      layOut(page);
    }
    expect(direction()).toBe('column');
    page.contents['cell-3'] = words(40);
    layOut(page);
    expect(direction()).toBe('row');
    expect(window.getComputedStyle(screen.getByTestId('cell-2')).minWidth).toBe('120px');
  });

  it('lines up again in a list that gets wide enough', () => {
    const { page } = show({ tracks: ['auto'] }, 90, { 'cell-1': words(111) });
    page.list = 110;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('column');
    page.list = 111;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
  });

  it('lines up again with a cell that gets short, each time it does', () => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) });
    for (const long of [words(340, 120), words(280)]) {
      page.contents['cell-2'] = long;
      expect(layOut(page).settled).toBe(true);
      expect(direction()).toBe('column');
      page.contents['cell-2'] = words(80);
      expect(layOut(page).settled).toBe(true);
      expect(direction()).toBe('row');
      expect(window.getComputedStyle(screen.getByTestId('cell-2')).minWidth).toBe('80px');
    }
  });

  it('keeps a stacked auto cell inside the list, and an aligned one at its own width', () => {
    const { page } = show({ tracks: ['auto'], from: 640 }, 390, { 'cell-1': words(100) });
    expect(window.getComputedStyle(contentOf('cell-1')).maxWidth).toBe('100%');
    page.list = 640;
    layOut(page);
    expect(direction()).toBe('row');
    expect(window.getComputedStyle(contentOf('cell-1')).maxWidth).not.toBe('100%');
  });

  const minWidth = (id: string) => window.getComputedStyle(screen.getByTestId(id)).minWidth;

  it('follows a label that gets short in the render that stacks the row, once it is lined up', () => {
    const { page, redraw } = show({ tracks: [1, 'auto', 'auto'] }, 700, { 'cell-2': words(358), 'cell-3': words(60) });
    expect(minWidth('cell-2')).toBe('358px');
    redraw({ columns: { tracks: [1, 'auto', 'auto'], from: 900 }, contents: { 'cell-2': words(47) } });
    layOut(page);
    expect(direction()).toBe('column');
    page.list = 1000;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('47px');
  });

  it.each([
    ['a width it never had', words(358)],
    ['the width it had before', words(47)],
  ])('lines up a label that gets short as the list narrows, the list told first, at %s', (_, before) => {
    const { page, redraw } = show({ tracks: [1, 'auto', 'auto'] }, 700, { 'cell-2': before, 'cell-3': words(60) });
    redraw({ contents: { 'cell-2': words(358) } });
    layOut(page);
    redraw({ list: 300, contents: { 'cell-2': words(47) } });
    act(() => tell(screen.getByTestId('list'), 300));
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('47px');
  });

  it.each([
    ['a width it never had', words(358)],
    ['the width it had before', words(47)],
  ])('follows a label that changes by itself in the instant the row stacks, at %s', (_, before) => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 700, { 'cell-2': before, 'cell-3': words(60) });
    // Not rendered again by the list: the cell's `children` are the same.
    page.contents['cell-2'] = words(358);
    layOut(page);
    act(() => tell(screen.getByTestId('list'), 300));
    expect(direction()).toBe('column');
    page.list = 300;
    page.contents['cell-2'] = words(47);
    expect(layOut(page).settled).toBe(true);
    page.list = 1000;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('47px');
  });

  it('follows a label that is as wide as the long one was stacked, once lined up', () => {
    const { page } = show({ tracks: [1, 'auto'] }, 300, { 'cell-2': words(340, 120) });
    page.contents['cell-2'] = words(120);
    // The width is the same, so no layout tells the change.
    expect(layOut(page).drawn).toEqual(['column']);
    page.list = 600;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('120px');
  });

  it('follows a label that changes as soon as the row lines up, to the width it was stacked at', () => {
    const { page } = show({ tracks: [1, 'auto'] }, 300, { 'cell-2': words(340, 120) });
    page.contents['cell-2'] = words(340, 130);
    expect(layOut(page, { rest: 0 }).drawn).toEqual(['column', 'row', 'column']);
    page.list = 600;
    layOut(page, { rest: 0 });
    expect(minWidth('cell-2')).toBe('340px');
    page.contents['cell-2'] = words(130);
    layOut(page, { rest: 0 });
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('130px');
  });

  it('leaves no timer behind a list that goes away', () => {
    const { page } = show({ tracks: ['auto'] }, 200, { 'cell-1': words(111) });
    page.list = 90;
    layOut(page, { rest: 0 });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('settles in a scaled view, where a view asked for its size answers the scaled one', () => {
    const { page, first } = show({ tracks: ['auto'] }, 90, { 'cell-1': words(111) }, { scale: 0.9 });
    expect(first.settled).toBe(true);
    expect(direction()).toBe('column');
    page.list = 200;
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-1')).toBe('111px');
  });

  it('stays as it is when its cells are rendered again with the same content', () => {
    const { page, redraw } = show({ tracks: ['auto'] }, 90, { 'cell-1': words(111) });
    for (const list of [90, 200]) {
      page.list = list;
      layOut(page);
      redraw();
      expect(layOut(page).drawn).toHaveLength(1);
    }
  });

  it('lines up a stacked label that a render makes short', () => {
    const { page, redraw } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) });
    redraw({ contents: { 'cell-2': words(80) } });
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect(minWidth('cell-2')).toBe('80px');
  });

  it('follows another cell that changes just after a long label stacked the row', () => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 700, { 'cell-2': words(80), 'cell-3': words(40) });
    page.contents['cell-2'] = words(900, 120);
    const { settled } = layOut(page, {
      onFlip: () => {
        page.contents['cell-3'] = words(210);
      },
    });
    expect(settled).toBe(true);
    expect(direction()).toBe('column');
    page.contents['cell-2'] = words(80);
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect([minWidth('cell-2'), minWidth('cell-3')]).toEqual(['80px', '210px']);
  });

  it.each([
    ['together', false],
    ['one by one', true],
  ])('settles two long labels that the list limits, told %s', (_, apart) => {
    const { page, first } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(400, 110) }, { apart });
    expect(first.settled).toBe(true);
    expect(direction()).toBe('column');
    expect(first.drawn.length).toBeLessThanOrEqual(5);
    page.contents = { 'cell-2': words(90), 'cell-3': words(70) };
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect([minWidth('cell-2'), minWidth('cell-3')]).toEqual(['90px', '70px']);
  });

  it('follows another cell that changes while the columns are being tried', () => {
    const { page } = show({ tracks: [1, 'auto', 'auto'] }, 300, { 'cell-2': words(340, 120), 'cell-3': words(60) });
    page.contents['cell-2'] = words(350, 125);
    const { drawn, settled } = layOut(page, {
      onFlip: () => {
        page.contents['cell-3'] = words(75);
      },
    });
    expect(settled).toBe(true);
    expect(drawn[drawn.length - 1]).toBe('column');
    page.contents['cell-2'] = words(80);
    expect(layOut(page).settled).toBe(true);
    expect(direction()).toBe('row');
    expect([minWidth('cell-2'), minWidth('cell-3')]).toEqual(['80px', '75px']);
  });

  it('settles where the page renders the list again each time it changes', () => {
    const { page, redraw } = show({ tracks: ['auto'] }, 200, { 'cell-1': words(111) });
    page.list = 90;
    const { settled } = layOut(page, { onFlip: () => redraw() });
    expect(settled).toBe(true);
    expect(direction()).toBe('column');
  });

  describe('a layout told through the handler of an older render', () => {
    /** Keeps the handler a view has now, to call it after a later render, as react-native-web does. */
    const handlerOf = (view: Element) => {
      const { __reactLayoutHandler: handler } = view as unknown as { __reactLayoutHandler: (event: unknown) => void };
      return (width: number) => act(() => handler({ nativeEvent: { layout: { width, height: 40 } } }));
    };
    const label = (id: string, column: number) => (
      <List.Cell key={id} column={column} dataTestId={id}>
        <Text>{id}</Text>
      </List.Cell>
    );
    const page = (rows: Record<string, React.ReactNode>) => (
      <List columns={{ tracks: [1, 'auto', 'auto'] }} dataTestId="list">
        {Object.entries(rows).map(([id, cells]) => (
          <List.Item key={id} dataTestId={id}>
            {cells}
          </List.Item>
        ))}
      </List>
    );
    const told = (widths: Record<string, number>) =>
      Object.entries(widths).forEach(([id, width]) => act(() => tell(id === 'list' ? screen.getByTestId(id) : contentOf(id), width)));

    it('goes to the column the cell is in now', () => {
      const { rerender } = render(page({ row: [label('moves', 2), label('stays', 3)] }));
      told({ list: 800, moves: 40, stays: 50 });
      const late = handlerOf(contentOf('moves'));
      rerender(page({ row: [label('stays', 2), label('moves', 3)] }));
      late(120);
      expect([minWidth('stays'), minWidth('moves')]).toEqual(['50px', '120px']);
    });

    it('is of the columns once the row is lined up', () => {
      render(page({ row: label('cell', 2) }));
      const late = handlerOf(contentOf('cell'));
      expect(direction()).toBe('column');
      told({ cell: 120, list: 300 });
      expect(direction()).toBe('row');
      late(340);
      expect(direction()).toBe('column');
      told({ cell: 120 });
      expect(direction()).toBe('column');
    });

    it('is not kept for a cell that is gone', () => {
      const { rerender } = render(page({ gone: label('leaves', 2), row: label('stays', 2) }));
      told({ list: 800, leaves: 90, stays: 40 });
      const late = handlerOf(contentOf('leaves'));
      rerender(page({ row: label('stays', 2) }));
      late(200);
      expect(minWidth('stays')).toBe('40px');
    });
  });
});
