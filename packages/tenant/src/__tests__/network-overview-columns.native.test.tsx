/**
 * The overview table on a device takes one decision for all its columns
 * (FUT-9782): each column as wide as its widest figure on the screen, side by
 * side in the header and in every row, or stacked in all of them where the
 * columns do not fit the line. A row with a figure wider than 123 px used to
 * stack alone, its figures away from their labels. Nothing is laid out here,
 * so each text's width and the line's are stated and handed over as a device
 * reports them.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFigureColumns } from '../network/overview/figure-columns.native';
import { createWebTenantOverview } from '../network/overview/react';
import type { TenantOverviewValues } from '../network/overview/model';
import { config, place } from './network-overview-fixtures';

afterEach(cleanup);

const WIDE = 9_999_999_900;
const NARROW = 4_500;
/** As long as WIDE on the screen, and short once summed with it. */
const OFFSET = -9_999_995_400;
/** What "R$ 99.999.999,00" and "R$ 45,00" take at the row's text size, measured in a browser. */
const WIDTH: Record<string, number> = { [`R$ ${WIDE}`]: 142, [`R$ ${OFFSET}`]: 142, [`R$ ${NARROW}`]: 71, 'R$ 0': 30 };
/** The card's line at 320 and at 390, in px. */
const AT_320 = 254;
const AT_390 = 324;

const PLACES = [
  place('net', null, 'network', 'Net'),
  place('a', 'net', 'unit', 'A'),
  place('b', 'net', 'unit', 'B'),
  place('g', 'net', 'group', 'G'),
  place('c', 'g', 'unit', 'C'),
];
const FIGURES = ['sales', 'costs'].map((key) => ({ key, label: key, column: `«${key}»`, format: (total: number) => `R$ ${total}` }));
const row = (sales: number, costs: number) => ({ sales, costs });

type Laid = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: { width: number } } }) => void };

/** What a device does after a frame: every box that asked is told its width, scaled by the reader's font size. */
function layOut(line: number, font = 1): void {
  act(() => {
    for (const node of document.querySelectorAll<Laid>('*')) {
      const figure = /^tenant-overview-cell-/.test(node.dataset.testid ?? '');
      // A figure is never laid out wider than the line: one that would be wraps in it.
      node.__reactLayoutHandler?.({ nativeEvent: { layout: { width: figure ? Math.min(line, (WIDTH[node.textContent ?? ''] ?? 0) * font) : line } } });
    }
  });
}

function draw(values: TenantOverviewValues) {
  const { NetworkOverview } = createWebTenantOverview(config({ figures: FIGURES }));
  const on = { onOpenPlace: vi.fn(), onOpenUnit: vi.fn(), onSeeNotice: vi.fn() };
  const element = (now: TenantOverviewValues) => <NetworkOverview read={{ state: 'ready', places: PLACES, values: now, notices: [] }} {...on} />;
  const view = render(element(values));
  return { update: (now: TenantOverviewValues) => view.rerender(element(now)) };
}

const px = (length: string): number => Number.parseFloat(length);

/** The header's cells' box and every row's, each with its direction and the widths its cells keep. */
function lines() {
  const header = screen.getByText('«sales»').parentElement!.parentElement!;
  const rows = screen.getAllByTestId(/^tenant-overview-cell-.*-sales$/).map((cell) => cell.parentElement!.parentElement!);
  const read = (box: HTMLElement) => ({
    direction: getComputedStyle(box).flexDirection,
    end: getComputedStyle(box).alignItems,
    order: [...box.children].map((cell) => cell.textContent),
    widths: [...box.children].map((cell) => px(getComputedStyle(cell).width) || px(getComputedStyle(cell).minWidth)),
  });
  return { header: read(header), rows: rows.map(read) };
}

const CASES = {
  'wide + wide': { values: { a: row(WIDE, WIDE), b: row(WIDE, WIDE) }, at320: 'column', widths: [142, 142] },
  'wide + narrow': { values: { a: row(WIDE, NARROW), b: row(WIDE, NARROW) }, at320: 'column', widths: [142, 123] },
  'narrow + wide': { values: { a: row(NARROW, WIDE), b: row(NARROW, WIDE) }, at320: 'column', widths: [123, 142] },
  'narrow + narrow': { values: { a: row(NARROW, NARROW), b: row(NARROW, NARROW) }, at320: 'row', widths: [123, 123] },
  'a mix of them': { values: { a: row(WIDE, NARROW), b: row(NARROW, WIDE) }, at320: 'column', widths: [142, 142] },
} as const;

describe.each(Object.entries(CASES))('figures %s', (_, { values, at320, widths }) => {
  it.each([
    [320, AT_320, at320],
    [390, AT_390, 'row'],
  ])('stand under their labels at %i, the header and every row alike', (_width, line, direction) => {
    draw(values);
    layOut(line);
    const { header, rows } = lines();
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const each of [header, ...rows]) {
      expect(each.direction).toBe(direction);
      expect(each.widths).toEqual(widths);
      if (direction === 'column') expect(each.end).toBe('flex-end');
    }
    // Stacked or not, a label and its figure hold the same place.
    expect(header.order).toEqual(['«sales»', '«costs»']);
    const a = screen.getByTestId('tenant-overview-cell-a-sales').parentElement!.parentElement!;
    expect([...a.children].map((cell) => cell.textContent)).toEqual([`R$ ${values.a.sales}`, `R$ ${values.a.costs}`]);
  });
});

describe('the one decision of the table', () => {
  it('goes back side by side when the long figure becomes a short one', () => {
    const { update } = draw({ a: row(WIDE, NARROW), b: row(NARROW, NARROW) });
    layOut(AT_320);
    expect(lines().header.direction).toBe('column');
    update({ a: row(NARROW, NARROW), b: row(NARROW, NARROW) });
    layOut(AT_320);
    const { header, rows } = lines();
    for (const each of [header, ...rows]) expect(each).toMatchObject({ direction: 'row', widths: [123, 123] });
  });

  it('stands side by side once a line that had no width gets one', () => {
    draw({ a: row(WIDE, WIDE), b: row(NARROW, NARROW) });
    layOut(0);
    layOut(AT_390);
    const { header, rows } = lines();
    for (const each of [header, ...rows]) expect(each).toMatchObject({ direction: 'row', widths: [142, 142] });
  });

  it('drops the figure of a row that a closed group hides', async () => {
    // Two units that cancel out: the group's sum is short, one unit's figure is long.
    const places = [...PLACES, place('d', 'g', 'unit', 'D')];
    const { NetworkOverview } = createWebTenantOverview(config({ figures: FIGURES }));
    const values = { c: row(WIDE, 0), d: row(OFFSET, 0), a: row(0, 0), b: row(0, 0) };
    render(<NetworkOverview read={{ state: 'ready', places, values, notices: [] }} onOpenPlace={vi.fn()} onOpenUnit={vi.fn()} onSeeNotice={vi.fn()} />);
    layOut(AT_320);
    expect(screen.getByTestId('tenant-overview-row-c')).toBeTruthy();
    expect(lines().header.direction).toBe('column');
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-g'));
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-row-c')).toBeNull());
    expect(lines().header).toMatchObject({ direction: 'row', widths: [123, 123] });
  });

  it('stacks every row at the largest font size, each figure whole', () => {
    draw(CASES['a mix of them'].values);
    layOut(AT_390, 3.1);
    const { header, rows } = lines();
    for (const each of [header, ...rows]) expect(each.direction).toBe('column');
    for (const figure of screen.getAllByTestId(/^tenant-overview-cell-/)) {
      const style = getComputedStyle(figure);
      expect(style.textOverflow).not.toBe('ellipsis');
      expect(style.whiteSpace).not.toBe('nowrap');
      // A figure wider than the line wraps in it: its cell goes no further.
      expect(getComputedStyle(figure.parentElement!).maxWidth).toBe('100%');
    }
  });
});

describe('the columns of a device', () => {
  const tell = (watched: object, width: number): void =>
    act(() => (watched as { onLayout: (event: object) => void }).onLayout({ nativeEvent: { layout: { width } } }));

  it('hold their floor side by side until the line is measured, and stack one px short of their line', () => {
    const { result } = renderHook(() => useFigureColumns(['a', 'b'], ['x', 'y']));
    expect(result.current).toMatchObject({ widths: [123, 123], stacked: false });
    tell(result.current.figure('b', 'x'), 142);
    expect(result.current).toMatchObject({ widths: [142, 123], stacked: false });
    // 142 and 123 with the 8 px between them.
    tell(result.current.line, 273);
    expect(result.current.stacked).toBe(false);
    tell(result.current.line, 272);
    expect(result.current.stacked).toBe(true);
  });

  it('take a new width, and not a rounding of the same one', () => {
    const { result } = renderHook(() => useFigureColumns(['a'], ['x']));
    tell(result.current.figure('a', 'x'), 142);
    tell(result.current.figure('a', 'x'), 142.3);
    expect(result.current.widths).toEqual([142]);
    tell(result.current.figure('a', 'x'), 143);
    expect(result.current.widths).toEqual([143]);
  });
});
