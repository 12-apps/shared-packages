import { act, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { List } from './List.native';

/**
 * react-native-web reads `onLayout` from one ResizeObserver and the element's
 * offset box; jsdom lays nothing out, so both are supplied.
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

function layOut(element: Element, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => {
    notify(element);
    // react-native-web measures in a timer of its own.
    vi.runAllTimers();
  });
}

const notify = (element: Element) =>
  layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);

/** The measured content of an auto cell: the one box inside its slot. */
const content = (id: string) => screen.getByTestId(id).firstElementChild as Element;
const style = (id: string) => window.getComputedStyle(screen.getByTestId(id));
/** What a row lays out, first to last: `null` for a held place. */
const places = (id: string) => Array.from(screen.getByTestId(id).children).map((place) => place.getAttribute('data-testid'));

interface RowSpec {
  id: string;
  button?: string;
  link?: string;
}

function Downloads({ rows, from = 640, onMount }: { rows: RowSpec[]; from?: number; onMount?: () => void }) {
  return (
    <List columns={{ tracks: [1, 'auto', 'auto'], from, gap: 1.5, stackGap: 1 }} dataTestId="list">
      {rows.map(({ id, button, link }) => (
        <List.Item key={id} dataTestId={id}>
          <List.Cell column={1} dataTestId={`${id}-text`}>
            {id}
          </List.Cell>
          {button ? (
            <List.Cell column={2} dataTestId={`${id}-button`}>
              {button}
            </List.Cell>
          ) : null}
          {link ? (
            <List.Cell column={3} dataTestId={`${id}-link`}>
              <Mounted onMount={onMount} />
              {link}
            </List.Cell>
          ) : null}
        </List.Item>
      ))}
    </List>
  );
}

function Mounted({ onMount }: { onMount?: () => void }) {
  React.useEffect(() => onMount?.(), [onMount]);
  return null;
}

const FULL: RowSpec = { id: 'full', button: 'Baixar', link: 'Copiar' };
const OTHER: RowSpec = { id: 'other', button: 'Abrir a loja', link: 'Copiar' };

describe('List columns (native)', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stays a list of list items', () => {
    render(<Downloads rows={[FULL, OTHER]} />);
    const list = screen.getByTestId('list');
    expect(list).toHaveAttribute('role', 'list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });

  it('stacks the cells until measured and below `from`, and lines them up from it', () => {
    render(<Downloads rows={[FULL]} />);
    expect(style('full').flexDirection).toBe('column');
    layOut(screen.getByTestId('list'), 639);
    expect(style('full').flexDirection).toBe('column');
    expect(style('full').gap).toBe('8px');
    layOut(screen.getByTestId('list'), 640);
    expect(style('full').flexDirection).toBe('row');
    expect(style('full').columnGap).toBe('12px');
    expect(style('full').alignItems).toBe('center');
  });

  it('gives every row the widest cell of each auto column', () => {
    render(<Downloads rows={[FULL, OTHER]} />);
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('full-button'), 80);
    layOut(content('other-button'), 140);
    layOut(content('full-link'), 60);
    expect(style('full-button').minWidth).toBe('140px');
    expect(style('other-button').minWidth).toBe('140px');
    expect(style('other-link').minWidth).toBe('60px');
    // The content keeps its own width in the slot, or it would report the shared one back.
    expect(window.getComputedStyle(content('full-button')).alignSelf).toBe('flex-start');
    expect(style('full-text').flexGrow).toBe('1');
    expect(style('full-text').minWidth).toBe('0px');
  });

  it('holds the place of a column a row lacks, between its cells and at its end', () => {
    render(
      <Downloads
        rows={[FULL, { id: 'no-button', link: 'Copiar' }, { id: 'no-link', button: 'Baixar' }, { id: 'text-only' }]}
      />,
    );
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('full-button'), 80);
    layOut(content('full-link'), 60);
    expect(places('no-button')).toEqual(['no-button-text', null, 'no-button-link']);
    expect(places('no-link')).toEqual(['no-link-text', 'no-link-button', null]);
    expect(places('text-only')).toEqual(['text-only-text', null, null]);
    const held = screen.getByTestId('text-only').children;
    expect(window.getComputedStyle(held[1] as Element).width).toBe('80px');
    expect(window.getComputedStyle(held[2] as Element).width).toBe('60px');
  });

  it('holds no place while the cells are stacked', () => {
    render(<Downloads rows={[{ id: 'text-only' }]} />);
    layOut(screen.getByTestId('list'), 390);
    expect(places('text-only')).toEqual(['text-only-text']);
  });

  it('follows a cell that grows or shrinks, a row that comes and a row that goes', () => {
    const { rerender } = render(<Downloads rows={[FULL, OTHER]} />);
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('full-button'), 80);
    layOut(content('other-button'), 140);
    layOut(content('other-button'), 100);
    expect(style('full-button').minWidth).toBe('100px');

    rerender(<Downloads rows={[FULL]} />);
    expect(style('full-button').minWidth).toBe('80px');

    rerender(<Downloads rows={[FULL, { id: 'late', button: 'Instalar agora' }]} />);
    layOut(content('late-button'), 170);
    expect(style('full-button').minWidth).toBe('170px');
  });

  it('forgets a cell measured after it is gone', () => {
    const { rerender } = render(<Downloads rows={[FULL, OTHER]} />);
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('full-button'), 80);
    layOut(content('other-button'), 140);
    act(() => notify(content('other-button')));
    rerender(<Downloads rows={[FULL]} />);
    act(() => vi.runAllTimers());
    expect(style('full-button').minWidth).toBe('80px');
  });

  it('draws again only when a shared width changed', () => {
    const commits = vi.fn();
    render(
      <React.Profiler id="list" onRender={commits}>
        <Downloads rows={[FULL, OTHER]} />
      </React.Profiler>,
    );
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('other-button'), 140);
    commits.mockClear();
    layOut(content('other-button'), 140);
    layOut(content('full-button'), 80);
    expect(commits).not.toHaveBeenCalled();
  });

  it('keeps the cells one under another where the auto columns leave no room', () => {
    render(<Downloads rows={[FULL]} from={0} />);
    layOut(screen.getByTestId('list'), 300);
    layOut(content('full-button'), 160);
    layOut(content('full-link'), 116);
    // 160 + 116 + two 12px gaps is the whole 300.
    expect(style('full').flexDirection).toBe('column');
    layOut(screen.getByTestId('list'), 301);
    expect(style('full').flexDirection).toBe('row');
  });

  it('keeps a cell mounted across the switch and across a neighbour that comes and goes', () => {
    const onMount = vi.fn();
    const { rerender } = render(<Downloads rows={[FULL]} onMount={onMount} />);
    layOut(screen.getByTestId('list'), 1000);
    rerender(<Downloads rows={[{ id: 'full', link: 'Copiar' }]} onMount={onMount} />);
    expect(places('full')).toEqual(['full-text', null, 'full-link']);
    rerender(<Downloads rows={[FULL]} onMount={onMount} />);
    layOut(screen.getByTestId('list'), 390);
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('moves a width with a cell that changes column', () => {
    const at = (column: number) => (
      <List columns={{ tracks: [1, 'auto', 'auto'] }} dataTestId="list">
        <List.Item dataTestId="moves">
          <List.Cell column={column} dataTestId="cell">x</List.Cell>
        </List.Item>
        <List.Item dataTestId="empty">
          <List.Cell column={1}>y</List.Cell>
        </List.Item>
      </List>
    );
    const { rerender } = render(at(2));
    layOut(screen.getByTestId('list'), 1000);
    layOut(content('cell'), 90);
    rerender(at(3));
    const held = screen.getByTestId('empty').children;
    expect(window.getComputedStyle(held[1] as Element).width).toBe('0px');
    expect(window.getComputedStyle(held[2] as Element).width).toBe('90px');
  });

  it('leaves a plain list inside a cell to its own rows', () => {
    render(
      <List columns={{ tracks: [1] }} dataTestId="outer">
        <List.Item>
          <List.Cell column={1}>
            <List>
              <List.Item dataTestId="inner">x</List.Item>
            </List>
          </List.Cell>
        </List.Item>
      </List>,
    );
    layOut(screen.getByTestId('outer'), 1000);
    expect(style('inner').flexDirection).toBe('column');
  });

  it('draws no disc and no indent with `bullets` too', () => {
    render(
      <List bullets columns={{ tracks: [1, 'auto'] }} dataTestId="both">
        <List.Item dataTestId="row">
          <List.Cell column={1} dataTestId="text">
            Caixa
          </List.Cell>
        </List.Item>
      </List>,
    );
    expect(screen.getByTestId('row')).toHaveTextContent(/^Caixa$/);
    layOut(screen.getByTestId('both'), 1000);
    expect(screen.getByTestId('row')).toHaveTextContent(/^Caixa$/);
    expect(places('row')).toEqual(['text', null]);
  });

  it('draws the discs of a bulleted list inside a cell', () => {
    render(
      <List columns={{ tracks: [1] }} dataTestId="outer">
        <List.Item>
          <List.Cell column={1}>
            <List bullets>
              <List.Item dataTestId="note">Caixa</List.Item>
              <List.Item>Balança</List.Item>
            </List>
          </List.Cell>
        </List.Item>
      </List>,
    );
    layOut(screen.getByTestId('outer'), 1000);
    expect(screen.getAllByText('•')).toHaveLength(2);
    expect(screen.getByTestId('note')).toHaveTextContent(/^•Caixa$/);
  });

  it('draws no disc of its own inside a bulleted row', () => {
    render(
      <List bullets>
        <List.Item>
          <List columns={{ tracks: [1] }} dataTestId="inner">
            <List.Item>
              <List.Cell column={1}>Caixa</List.Cell>
            </List.Item>
          </List>
        </List.Item>
      </List>,
    );
    // One disc, the outer row's.
    expect(screen.getAllByText('•')).toHaveLength(1);
    expect(screen.getByTestId('inner')).toHaveTextContent(/^Caixa$/);
  });

  it('draws the padding and the hairline a row asks for, with and without columns', () => {
    const row = (
      <List.Item py={1.5} bordered="top" dataTestId="row">
        <List.Cell column={1}>x</List.Cell>
      </List.Item>
    );
    const { rerender } = render(<List columns={{ tracks: [1] }}>{row}</List>);
    const drawn = () => [style('row').paddingTop, style('row').borderTopWidth, style('row').borderBottomWidth];
    expect(drawn()).toEqual(['12px', '1px', '0px']);
    rerender(<List>{row}</List>);
    expect(drawn()).toEqual(['12px', '1px', '0px']);
  });
});
