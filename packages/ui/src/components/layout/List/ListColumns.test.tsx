import { act, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { List } from './List';
import { autoColumnsFit, emptyBefore, listTemplate, listTracks, trackIndex, widestCells } from './ListColumns.metrics';

describe('List columns metrics', () => {
  it('writes a share as minmax(0, …fr) and auto as auto, a bad share as 1', () => {
    expect(listTemplate(listTracks({ tracks: [1, 'auto', 'auto'] }))).toBe('minmax(0, 1fr) auto auto');
    expect(listTracks({ tracks: [0, Number.NaN, 2, 'auto'] })).toEqual([1, 1, 2, 'auto']);
    expect(listTracks({ tracks: [] })).toEqual([1]);
  });

  it('counts columns from 1 and keeps a column the list lacks inside it', () => {
    const tracks = [1, 'auto', 'auto'] as const;
    expect([1, 2, 3].map((column) => trackIndex(tracks, column))).toEqual([0, 1, 2]);
    expect([0, -4, Number.NaN, 9].map((column) => trackIndex(tracks, column))).toEqual([0, 0, 0, 2]);
  });

  it('names the columns a row lacks before a cell, and those that end the row', () => {
    expect(emptyBefore([0, 1, 2], 2)).toEqual([]);
    expect(emptyBefore([0, 2], 2)).toEqual([1]);
    expect(emptyBefore([2], 2)).toEqual([0, 1]);
    expect(emptyBefore([0], 3)).toEqual([1, 2]);
    expect(emptyBefore([], 3)).toEqual([0, 1, 2]);
  });

  it('takes the widest cell of each column, undefined where a column has none', () => {
    expect(widestCells([{ column: 1, width: 80 }, { column: 1, width: 120 }, { column: 3, width: 24 }])).toEqual([undefined, 120, undefined, 24]);
    expect(widestCells([])).toEqual([]);
  });

  it('fits while the auto columns and the gaps leave the shares some width', () => {
    expect(autoColumnsFit([1, 'auto', 'auto'], [undefined, 100, 50], 10, 171)).toBe(true);
    expect(autoColumnsFit([1, 'auto', 'auto'], [undefined, 100, 50], 10, 170)).toBe(false);
    expect(autoColumnsFit(['auto', 'auto'], [100, 50], 10, 160)).toBe(true);
    expect(autoColumnsFit(['auto', 'auto'], [100, 50], 10, 159)).toBe(false);
  });
});

/** jsdom lays nothing out: the list's width is supplied, and the resize fired by hand. */
const resize: { notify?: () => void } = {};

class BoxObserver {
  constructor(notify: () => void) {
    resize.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function resizeTo(element: HTMLElement, width: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
  act(() => resize.notify?.());
}

function renderAt(width: number, ui: React.ReactElement) {
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
  const result = render(ui);
  spy.mockRestore();
  return result;
}

const downloads = (from?: number) => (
  <List columns={{ tracks: [1, 'auto', 'auto'], from, gap: 1.5, stackGap: 1 }} gap={1} aria-label="Downloads" dataTestId="list">
    <List.Item py={1.5} dataTestId="full">
      <List.Cell column={1} dataTestId="full-text">Caixa</List.Cell>
      <List.Cell column={2} dataTestId="full-button">Baixar</List.Cell>
      <List.Cell column={3} dataTestId="full-link">Copiar link</List.Cell>
    </List.Item>
    <List.Item py={1.5} bordered="top" dataTestId="no-button">
      <List.Cell column={1}>Balança</List.Cell>
      <List.Cell column={3} dataTestId="no-button-link">Copiar link</List.Cell>
    </List.Item>
  </List>
);

const style = (id: string) => window.getComputedStyle(screen.getByTestId(id));

describe('List columns (web)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', BoxObserver));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stays a <ul> of <li>, the cells the rows’ own children', () => {
    renderAt(1000, downloads(640));
    const list = screen.getByRole('list', { name: 'Downloads' });
    expect(list.tagName).toBe('UL');
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.tagName)).toEqual(['LI', 'LI']);
    expect(rows.every((row) => row.parentElement === list)).toBe(true);
    expect(screen.getByTestId('full-link').parentElement).toBe(rows[0]);
  });

  it('declares the tracks on the list and makes each row a subgrid of it', () => {
    renderAt(1000, downloads(640));
    expect(style('list').gridTemplateColumns).toBe('minmax(0, 1fr) auto auto');
    expect(style('list').columnGap).toBe('12px');
    expect(style('list').rowGap).toBe('8px');
    expect(style('list').justifyContent).toBe('start');
    for (const row of ['full', 'no-button']) {
      expect(style(row).display).toBe('grid');
      expect(style(row).gridTemplateColumns).toBe('subgrid');
      expect(style(row).gridColumn).toBe('1/-1');
      expect(style(row).alignItems).toBe('center');
    }
  });

  it('places a cell by its column, whichever cells the row has', () => {
    renderAt(1000, downloads(640));
    expect(style('full-button').gridColumn).toBe('2');
    expect(style('full-link').gridColumn).toBe('3');
    expect(style('no-button-link').gridColumn).toBe('3');
    expect(style('no-button-link').gridRow).toBe('1');
  });

  it('fills a share and keeps an auto cell at its own width, breaking a long word', () => {
    renderAt(1000, downloads(640));
    expect(style('full-text').alignItems).toBe('stretch');
    expect(style('full-button').alignItems).toBe('flex-start');
    expect(Number.parseFloat(style('full-text').minWidth)).toBe(0);
    expect(style('full-text').overflowWrap).toBe('anywhere');
  });

  it('draws the padding and the hairline a row asks for, and none otherwise', () => {
    renderAt(1000, downloads(640));
    expect(style('full').paddingTop).toBe('12px');
    expect(style('full').paddingBottom).toBe('12px');
    expect(style('no-button').borderTopWidth).toBe('1px');
    expect(style('no-button').borderBottomWidth).toBe('0px');
    expect(style('full').borderTopStyle).not.toBe('solid');
  });

  it('switches on the list’s own width, at `from`, without remounting a cell', () => {
    renderAt(639, downloads(640));
    const cell = screen.getByTestId('no-button-link');
    expect(style('list').gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(style('full').flexDirection).toBe('column');
    expect(style('full').gap).toBe('8px');
    expect(style('no-button-link').gridColumn).not.toBe('3');

    resizeTo(screen.getByTestId('list'), 640);
    expect(style('full').gridTemplateColumns).toBe('subgrid');
    expect(screen.getByTestId('no-button-link')).toBe(cell);

    resizeTo(screen.getByTestId('list'), 639);
    expect(style('full').flexDirection).toBe('column');
  });

  it('raises `from` with the base font', () => {
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element === document.documentElement ? ({ fontSize: '20px' } as CSSStyleDeclaration) : computed(element, pseudo),
    );
    renderAt(700, downloads(640));
    expect(style('full').flexDirection).toBe('column');
    resizeTo(screen.getByTestId('list'), 800);
    expect(style('full').gridTemplateColumns).toBe('subgrid');
  });

  it('is always aligned without `from`', () => {
    renderAt(200, downloads());
    expect(style('full').gridTemplateColumns).toBe('subgrid');
  });

  it('leaves a plain list inside a cell to its own rows', () => {
    renderAt(
      1000,
      <List columns={{ tracks: [1] }}>
        <List.Item>
          <List.Cell column={1}>
            <List>
              <List.Item dataTestId="inner">x</List.Item>
            </List>
          </List.Cell>
        </List.Item>
      </List>,
    );
    expect(style('inner').display).not.toBe('grid');
  });

  it('draws no disc and no indent with `bullets` too', () => {
    renderAt(
      1000,
      <List bullets columns={{ tracks: [1, 'auto'] }} dataTestId="both">
        <List.Item dataTestId="row">
          <List.Cell column={1}>Caixa</List.Cell>
        </List.Item>
      </List>,
    );
    expect(style('both').listStyle).toBe('none');
    expect(style('both').paddingLeft).toBe('0px');
    expect(style('row').gridTemplateColumns).toBe('subgrid');
  });

  it('draws the discs of a bulleted list inside a cell', () => {
    renderAt(
      1000,
      <List columns={{ tracks: [1] }}>
        <List.Item>
          <List.Cell column={1}>
            <List bullets dataTestId="notes">
              <List.Item dataTestId="note">Caixa</List.Item>
            </List>
          </List.Cell>
        </List.Item>
      </List>,
    );
    expect(style('notes').listStyle).toBe('disc');
    expect(style('notes').paddingLeft).toBe('20px');
    // The marker is the browser's, which only a list item box has.
    expect(style('note').display).toBe('list-item');
  });

  it('draws no disc of its own inside a bulleted row', () => {
    renderAt(
      1000,
      <List bullets dataTestId="outer">
        <List.Item>
          <List columns={{ tracks: [1] }} dataTestId="inner">
            <List.Item>
              <List.Cell column={1}>Caixa</List.Cell>
            </List.Item>
          </List>
        </List.Item>
      </List>,
    );
    expect(style('outer').listStyle).toBe('disc');
    expect(style('inner').listStyle).toBe('none');
    expect(style('inner').paddingLeft).toBe('0px');
  });
});

describe('List rows without columns (web)', () => {
  it('take the padding and the hairline too', () => {
    render(
      <List>
        <List.Item py={1} bordered="bottom" dataTestId="row">
          x
        </List.Item>
      </List>,
    );
    expect(style('row').paddingTop).toBe('8px');
    expect(style('row').borderBottomWidth).toBe('1px');
    expect(style('row').borderTopWidth).toBe('0px');
  });

  it('draws a cell as a plain box', () => {
    render(<List.Cell column={2} dataTestId="cell">x</List.Cell>);
    expect(style('cell').gridColumn).not.toBe('2');
  });
});
