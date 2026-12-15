import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Columns } from './Columns.native';

/**
 * The native half measures itself: `onLayout`, which react-native-web reads
 * from one ResizeObserver and the element's offset box. jsdom lays nothing
 * out, so both are supplied, as the Dialog keyboard test does.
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
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 200 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const twoColumns = () => (
  <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="cols">
    <div data-testid="a">a</div>
    <div data-testid="b">b</div>
    <div data-testid="c">c</div>
  </Columns>
);

/** The cell a child sits in: always a direct child of the box. */
const cellOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;

/** A child with state of its own that reports each mount: a remount loses what was typed. */
function Field({ onMount }: { onMount: () => void }) {
  React.useEffect(onMount, [onMount]);
  const [value, setValue] = React.useState('initial');
  return <input data-testid="field" value={value} onChange={(event) => setValue(event.target.value)} />;
}

const field = () => screen.getByTestId('field') as HTMLInputElement;

/** A Columns whose first child comes and goes, before a typed field. */
function WithBanner({ banner, onMount }: { banner: boolean; onMount: () => void }) {
  return (
    <Columns columns={[1, 1]} from={760} dataTestId="banner-box">
      {banner ? <div data-testid="banner">banner</div> : null}
      <div data-testid="other">other</div>
      <Field onMount={onMount} />
    </Columns>
  );
}


/**
 * A layout model for what jsdom cannot lay out: the box's REAL width from its
 * cells as they are styled now, reported to `onLayout` rounded to the px, as
 * react-native-web's `offsetWidth` is.
 */
const pxOf = (value: string): number | null => (value.endsWith('px') ? Number.parseFloat(value) : null);

interface Cells {
  /** The cells' own px widths, where a cell carries one. */
  px: number[];
  /** The cells' bases as fractions of the box, where they are percentages. */
  bases: number[];
}

function cellsOf(box: HTMLElement): Cells {
  const styles = Array.from(box.children).map((cell) => window.getComputedStyle(cell));
  return {
    px: styles.map((style) => pxOf(style.width)).filter((width): width is number => width !== null),
    bases: styles.filter((style) => style.flexBasis.endsWith('%')).map((style) => Number.parseFloat(style.flexBasis) / 100),
  };
}

const isRow = (box: HTMLElement) => window.getComputedStyle(box).flexDirection === 'row';

/**
 * A box an ancestor sizes by content, capped (`Box align="center"` › `Box maxWidth`):
 * its content's width in one column, wider side by side; px cells are their own sum.
 */
function contentSizedWidth(box: HTMLElement, gap: number, natural: { narrow: number; wide: number }, room: number): number {
  const { px } = cellsOf(box);
  const content = !isRow(box) ? natural.narrow : px.length > 0 ? px.reduce((sum, width) => sum + width, 0) + gap * (px.length - 1) : natural.wide;
  return Math.min(room, content);
}

/** Lays the box out at `width` and waits for `onLayout` to land: a row from `from` up, a column below. */
async function measuredAt(box: HTMLElement, width: number, from: number): Promise<void> {
  layOut(box, width);
  await waitFor(() => expect(isRow(box)).toBe(width >= from));
}

/** Lays the box out until it settles (at most 12 passes); returns every reported width. */
async function settle(box: HTMLElement, from: number, widthNow: () => number): Promise<number[]> {
  const seen: number[] = [];
  for (let pass = 0; pass < 12; pass += 1) {
    const next = Math.round(widthNow());
    if (seen.at(-1) === next && seen.at(-2) === next) break;
    seen.push(next);
    await measuredAt(box, next, from);
  }
  return seen;
}

/** A full row fits on one line of a box whose real width is `actual`. */
function rowFits(box: HTMLElement, actual: number, gap: number, columns: number): boolean {
  const { px, bases } = cellsOf(box);
  const row = px.length > 0 ? px.slice(0, columns) : bases.slice(0, columns).map((basis) => basis * actual);
  if (row.length !== columns) return false;
  return row.reduce((sum, width) => sum + width, 0) + gap * (columns - 1) <= actual;
}

const pair = (from: number, id: string) => (
  <Columns columns={[1, 1]} from={from} gap={1} dataTestId={id}>
    <div>a</div>
    <div>b</div>
  </Columns>
);

describe('Columns (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is one column before it has measured itself, filling its parent as the web box does', () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    expect(box).toHaveStyle({ flexDirection: 'column', gap: '16px', width: '100%', flexShrink: '1', minWidth: '0px' });
    expect(cellOf('a').parentElement).toBe(box);
  });

  it('stays one column below its threshold (390)', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 390);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('b')).not.toHaveStyle({ flexBasis: '39.3%' });
  });

  it('wraps side by side in its fractions from the threshold (1280), an extra child one column wide', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 1280);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(box).toHaveStyle({ flexWrap: 'wrap', alignItems: 'flex-start' });
    // A share of the line less the gaps, in percent of the box: (1280 - 16) / 1280 = 98.75%, split 3:2,
    // the basis 0.5% under it and a grow of the share, so the row ends at the grid's widths.
    expect(cellOf('a')).toHaveStyle({ flexBasis: '58.95%', flexGrow: '3', maxWidth: '59.251%', minWidth: '0px' });
    expect(cellOf('b')).toHaveStyle({ flexBasis: '39.3%', flexGrow: '2', maxWidth: '39.501%' });
    expect(cellOf('c')).toHaveStyle({ flexBasis: '58.95%', maxWidth: '59.251%' });
    for (const id of ['a', 'b', 'c']) expect(cellOf(id).parentElement).toBe(box);
  });

  it('goes back to one column when the box narrows again', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 760);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    layOut(box, 759);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('a')).not.toHaveStyle({ flexBasis: '58.95%' });
  });

  it('keeps a child mounted, with what was typed, through the first measure and across 759 -> 760 -> 759', async () => {
    const onMount = vi.fn();
    render(
      <Columns columns={[1, 1]} from={760} dataTestId="form">
        <Field onMount={onMount} />
        <div data-testid="other">b</div>
      </Columns>,
    );
    const box = screen.getByTestId('form');
    fireEvent.change(field(), { target: { value: 'typed' } });
    layOut(box, 759);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(field().value).toBe('typed');
    layOut(box, 760);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    layOut(box, 759);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('keeps a child mounted when the box is wide from its first measure', async () => {
    const onMount = vi.fn();
    render(
      <Columns columns={[1, 1]} from={760} dataTestId="wide">
        <Field onMount={onMount} />
      </Columns>,
    );
    const box = screen.getByTestId('wide');
    fireEvent.change(field(), { target: { value: 'typed' } });
    layOut(box, 1280);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['narrow', 390, 'column'],
    ['wide', 1280, 'row'],
  ])('keeps a child mounted when a sibling before it goes and comes back (%s)', async (_, width, direction) => {
    const onMount = vi.fn();
    const { rerender } = render(<WithBanner banner onMount={onMount} />);
    const box = screen.getByTestId('banner-box');
    layOut(box, width);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: direction }));
    fireEvent.change(field(), { target: { value: 'typed' } });
    rerender(<WithBanner banner={false} onMount={onMount} />);
    await waitFor(() => expect(screen.queryByTestId('banner')).toBeNull());
    expect(field().value).toBe('typed');
    rerender(<WithBanner banner onMount={onMount} />);
    expect(screen.getByTestId('banner')).toBeInTheDocument();
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['narrow', 390, 'column'],
    ['wide', 1280, 'row'],
  ])('keeps keyed children mounted when one is inserted at the front (%s)', async (_, width, direction) => {
    const mounts = vi.fn();
    function Item({ id }: { id: string }) {
      React.useEffect(() => mounts(id), [id]);
      return <div data-testid={id}>{id}</div>;
    }
    const list = (ids: string[]) => (
      <Columns columns={[1, 1]} from={760} dataTestId="list">
        {ids.map((id) => (
          <Item key={id} id={id} />
        ))}
      </Columns>
    );
    const { rerender } = render(list(['l1', 'l2', 'l3']));
    const box = screen.getByTestId('list');
    layOut(box, width);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: direction }));
    rerender(list(['l0', 'l1', 'l2', 'l3']));
    expect(mounts.mock.calls.map(([id]) => id)).toEqual(['l1', 'l2', 'l3', 'l0']);
  });

  it('settles side by side when a content-sized box is offered exactly `from`', async () => {
    render(pair(400, 'exact'));
    const box = screen.getByTestId('exact');
    const widths = await settle(box, 400, () => contentSizedWidth(box, 8, { narrow: 420, wide: 640 }, 400));
    expect(widths.slice(-2)).toEqual([400, 400]);
    expect(isRow(box)).toBe(true);
  });

  it('grows back to its fresh-load width after its ancestor shrank and grew again', async () => {
    render(pair(300, 'regrow'));
    const box = screen.getByTestId('regrow');
    const natural = { narrow: 420, wide: 640 };
    const fresh = (await settle(box, 300, () => contentSizedWidth(box, 8, natural, 400))).at(-1);
    await settle(box, 300, () => contentSizedWidth(box, 8, natural, 340));
    const after = (await settle(box, 300, () => contentSizedWidth(box, 8, natural, 400))).at(-1);
    expect(fresh).toBe(400);
    expect(after).toBe(fresh);
    expect(isRow(box)).toBe(true);
  });

  it('turns at `from` a px either way, both ways, with the row fitting its real width each time', async () => {
    render(pair(760, 'edge'));
    const box = screen.getByTestId('edge');
    // Real widths 760.4, 759.4, 760.6, 759.6, reported rounded: row, column, row, row (760 is `from`).
    for (const actual of [760.4, 759.4, 760.6, 759.6]) {
      const rounded = Math.round(actual);
      await measuredAt(box, rounded, 760);
      if (rounded >= 760) expect(rowFits(box, actual, 8, 2)).toBe(true);
    }
  });

  it('keeps a full row on one line through px shrinks that a rounded measure hides', async () => {
    render(pair(760, 'shrink'));
    const box = screen.getByTestId('shrink');
    // The real widths, each reported rounded: 1280, 1279, 1279, 1280, 1279.
    for (const actual of [1280.4, 1279.4, 1278.6, 1279.6, 1278.6]) {
      await measuredAt(box, Math.round(actual), 760);
      expect(rowFits(box, actual, 8, 2)).toBe(true);
    }
  });
});
