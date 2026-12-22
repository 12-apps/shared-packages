import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, draw, LayoutObserver, layOut, WEEK, windowOf } from './__tests__/native-grid.native';
import type { ScheduleGridProps } from './ScheduleGrid.types.native';

const widthOf = (element: Element | null | undefined): string => (element as HTMLElement).style.width;
const nameWidth = (): string => widthOf(screen.getAllByRole('rowheader')[0]);
const dayWidth = (): string => widthOf(at('cell-ana-3'));
const scroller = (): HTMLElement => at('scroll');
// eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `layOut` pins every width
const scrolled = (): number => scroller().scrollLeft;
/** The person's own scroll. */
const scrollByHand = (left: number): void => {
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `layOut` pins every width
  scroller().scrollLeft = left;
};
const content = (): Element => scroller().firstElementChild as Element;
/** The days of a week, their gaps and the narrow total: what scrolls. */
const reachOf = (day: number, total: number, days = 7): number => days * day + total + days * 6;
/** Whole layout pass of a pane `width` wide, in the order a device may send it. */
async function settle(width: number, inner: number, viewport = width - 146): Promise<void> {
  await layOut(at(''), { width, height: 300 });
  await layOut(scroller(), { width: viewport, height: 300 });
  await layOut(content(), { width: inner, height: 300 });
}

describe('ScheduleGrid (native) layout', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('the columns at a width', () => {
    it.each<[number, string, string, string]>([
      [1280, '200px', '', '56px'],
      [960, '140px', '', '40px'],
      [900, '140px', '152px', '40px'],
      [599, '120px', '136px', '40px'],
      [320, '120px', '136px', '40px'],
    ])('at %i: names %s, days %s (empty: they share what is left)', async (width, name, day, total) => {
      draw();
      await layOut(at(''), { width, height: 300 });
      expect(nameWidth()).toBe(name);
      expect(dayWidth()).toBe(day);
      expect(widthOf(screen.getByRole('columnheader', { name: 'horas' }))).toBe(total);
      expect(widthOf(content())).toBe(day ? '' : '100%');
    });

    it('uses the window until the grid has a width of its own, and again when it is hidden', async () => {
      windowOf(390);
      draw();
      expect(dayWidth()).toBe('136px');
      await layOut(at(''), { width: 0 });
      expect(dayWidth()).toBe('136px');
      cleanup();
      windowOf(1280);
      draw();
      await layOut(at(''), { width: 0 });
      expect(nameWidth()).toBe('200px');
    });

    it('fits by the reader’s font scale and the theme’s density, and grows its boxes with them', async () => {
      windowOf(1280, 1.5);
      draw();
      await layOut(at(''), { width: 1280 });
      // 1280 at 1.5 is a pane of 853: the days scroll.
      expect(nameWidth()).toBe('210px');
      expect(dayWidth()).toBe('228px');
      expect(at('cell-ana-3').style.minHeight).toBe('84px');
      cleanup();
      windowOf(1280);
      draw({}, { mode: 'light', density: 'compact' });
      expect(Number.parseFloat(at('cell-ana-3').style.minHeight)).toBeLessThan(56);
    });

    it('keeps the same scroller when the days stop fitting, so a turned device loses nothing', async () => {
      draw();
      await layOut(at(''), { width: 1280 });
      const [before, block] = [scroller(), at('block-k1')];
      await layOut(at(''), { width: 390 });
      expect(scroller()).toBe(before);
      expect(at('block-k1')).toBe(block);
    });
  });

  describe('a line’s two halves', () => {
    const name = () => screen.getAllByRole('rowheader')[0] as HTMLElement;

    it('stretches the days to a taller name, and the name to taller days', async () => {
      draw();
      await layOut(name().firstElementChild as Element, { width: 116, height: 92 });
      expect(at('row-ana').style.minHeight).toBe('92px');
      expect(at('row-bia').style.minHeight).toBe('');
      await layOut(at('row-ana'), { width: 900, height: 120 });
      expect(name().style.minHeight).toBe('120px');
    });

    it('shrinks again with a shorter name, and ignores a device’s rounding', async () => {
      draw();
      await layOut(name().firstElementChild as Element, { width: 116, height: 92 });
      await layOut(name().firstElementChild as Element, { width: 116, height: 92.4 });
      expect(at('row-ana').style.minHeight).toBe('92px');
      await layOut(name().firstElementChild as Element, { width: 116, height: 40 });
      expect(at('row-ana').style.minHeight).toBe('40px');
    });

    it('keeps two lines of one person apart', async () => {
      const row = { id: 'ana', label: 'Ana Lima' };
      draw({ groups: [{ title: 'Cozinha', rows: [row] }, { title: 'Salão', rows: [row] }] });
      await layOut(name().firstElementChild as Element, { width: 116, height: 92 });
      expect(screen.getAllByTestId('sg-row-ana').map((line) => line.style.minHeight)).toEqual(['92px', '']);
    });

    it('gives the corner and the header one height, the header’s own padding counted once', async () => {
      draw({ corner: 'Movimento' });
      await layOut(at('corner').firstElementChild as Element, { width: 120, height: 60 });
      expect(at('header').style.minHeight).toBe('72px');
      await layOut(at('header'), { width: 900, height: 80 });
      expect((at('corner').parentElement as HTMLElement).style.minHeight).toBe('80px');
    });

    it('leaves the days a gap as tall as a group’s title', async () => {
      draw();
      const title = screen.getByText('Cozinha').parentElement as HTMLElement;
      expect(title.style.width).toBe('1280px');
      await layOut(title, { width: 1280, height: 34 });
      expect((screen.getByRole('rowgroup').firstElementChild as HTMLElement).style.minHeight).toBe('34px');
    });
  });

  describe('scrollToDay', () => {
    /** Day `day` first after the names, on a 704 pane: 152 and the gap. */
    const placeOf = (day: number): number => day * 158;
    const WEEK_WIDE = reachOf(152, 40);

    it('does nothing until the grid, its scroller and its content are laid out, whichever comes last', async () => {
      draw({ scrollToDay: 2 });
      await layOut(content(), { width: WEEK_WIDE });
      await layOut(scroller(), { width: 558 });
      expect(scrolled()).toBe(0);
      await layOut(at(''), { width: 704 });
      expect(scrolled()).toBe(placeOf(2));
      cleanup();
      draw({ scrollToDay: 2 });
      await layOut(at(''), { width: 704 });
      await layOut(scroller(), { width: 558 });
      expect(scrolled()).toBe(0);
      await layOut(content(), { width: WEEK_WIDE });
      expect(scrolled()).toBe(placeOf(2));
    });

    it('waits for the content of THIS width: a scroller still holding the old, shorter days is not scrolled', async () => {
      draw({ scrollToDay: 2 });
      await settle(704, 558);
      expect(scrolled()).toBe(0);
      await layOut(content(), { width: WEEK_WIDE });
      expect(scrolled()).toBe(placeOf(2));
    });

    it('stops at the end of the days', async () => {
      draw({ scrollToDay: 6 });
      await settle(704, WEEK_WIDE);
      expect(scrolled()).toBe(WEEK_WIDE - 558);
    });

    it('leaves the person’s own scroll alone after a redraw or a resize, and follows a new day', async () => {
      const { again } = draw({ scrollToDay: 2 });
      await settle(704, WEEK_WIDE);
      scrollByHand(20);
      again({ scrollToDay: 2, totalLabel: 'h' });
      await settle(836, WEEK_WIDE);
      expect(scrolled()).toBe(20);
      again({ scrollToDay: 1 });
      expect(scrolled()).toBe(placeOf(1));
    });

    it('counts a day that already fits as shown: a later turn of the device does not jump', async () => {
      draw({ scrollToDay: 3 });
      await settle(1280, 1080);
      await settle(704, WEEK_WIDE);
      expect(scrolled()).toBe(0);
    });

    it.each([7, -1, 1.5, Number.NaN, undefined])('ignores a day the grid does not have (%s), and takes it once it does', async (day) => {
      const { again } = draw({ scrollToDay: day });
      await settle(704, WEEK_WIDE);
      expect(scrolled()).toBe(0);
      again({ scrollToDay: 1 });
      expect(scrolled()).toBe(placeOf(1));
    });

    it('opens on a day that arrives with more columns', async () => {
      const { again } = draw({ scrollToDay: 7 });
      await settle(704, WEEK_WIDE);
      again({ scrollToDay: 7, columns: [...WEEK, ...WEEK.map((column) => ({ ...column, label: `${column.label} b` }))] });
      await layOut(content(), { width: reachOf(152, 40, 14) });
      expect(scrolled()).toBe(placeOf(7));
    });

    it.each<[string, Partial<ScheduleGridProps>]>([
      ['the rows load', { loading: true }],
      ['the week failed', { error: 'Não deu' }],
      ['there is no one', { groups: [] }],
    ])('waits while %s', async (_name, props) => {
      const { again } = draw({ scrollToDay: 2, ...props });
      await settle(704, WEEK_WIDE);
      expect(scrolled()).toBe(0);
      again({ scrollToDay: 2 });
      expect(scrolled()).toBe(placeOf(2));
    });
  });
});
