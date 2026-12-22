import { act, render, screen } from '@testing-library/react';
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
function layOut(page: Page): { drawn: string[]; settled: boolean } {
  const drawn = [direction()];
  const draw = (change: () => void) => {
    act(change);
    if (direction() !== drawn[drawn.length - 1]) drawn.push(direction());
  };
  for (let pass = 0; pass < 40; pass += 1) {
    const views = [screen.getByTestId('list'), ...Object.keys(page.contents).map(contentOf)];
    const changed = views.filter((view) => page.told.get(view) !== widthOf(page, view));
    if (changed.length === 0) return { drawn, settled: true };
    changed.forEach((view) => page.told.set(view, widthOf(page, view)));
    draw(() => {
      layout.notify?.(changed.map((target) => ({ target }) as unknown as ResizeObserverEntry), {} as ResizeObserver);
      // react-native-web measures in a timer of its own.
      vi.runAllTimers();
    });
    // A device may tell a layout before it answers a view asked for its size.
    for (let told = 0; page.early && told < 2; told += 1) draw(() => views.forEach((view) => tell(view, widthOf(page, view))));
    // A view asked for its size by what that drew answers before anything else changes.
    draw(() => vi.runAllTimers());
  }
  return { drawn, settled: false };
}

const words = (oneLine: number, longestLine = Infinity): Content => ({
  aligned: oneLine,
  stacked: (list) => (oneLine <= list ? oneLine : Math.min(list, longestLine)),
});

function show(columns: ListColumns, list: number, contents: Record<string, Content>, early = false): { page: Page; first: ReturnType<typeof layOut> } {
  const shown: Page = { list, contents, told: new Map(), early };
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function offsetWidth(this: HTMLElement) {
    return widthOf(shown, this);
  });
  render(
    <List columns={columns} dataTestId="list">
      <List.Item dataTestId="row">
        {columns.tracks.map((track, index) =>
          track === 'auto' && contents[`cell-${index + 1}`] === undefined ? null : (
            <List.Cell key={index} column={index + 1} dataTestId={`cell-${index + 1}`}>
              <Text>x</Text>
            </List.Cell>
          ),
        )}
      </List.Item>
    </List>,
  );
  return { page: shown, first: layOut(shown) };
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
    const { first } = show({ tracks: ['auto'] }, 90, { 'cell-1': words(111) }, true);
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
});
