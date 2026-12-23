import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, draw, LayoutObserver, layOut, resized, WEEK, windowOf } from './__tests__/native-grid.native';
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
/** The view the grid reads its own width on. */
const ruler = (): Element => at('').firstElementChild as Element;
const content = (): Element => scroller().firstElementChild as Element;
/** The days of a week, their gaps and the narrow total: what scrolls. */
const reachOf = (day: number, total: number, days = 7): number => days * day + total + days * 6;
/** Whole layout pass of a pane `width` wide, in the order a device may send it. */
async function settle(width: number, inner: number, viewport = width - 146): Promise<void> {
  await layOut(ruler(), { width, height: 300 });
  await layOut(scroller(), { width: viewport, height: 300 });
  await layOut(content(), { width: inner, height: 300 });
}

/** Boxes a device can read in the commit that draws them, by element; an `undefined` box is not laid out. */
function laidOutAtOnce(boxOf: (element: HTMLElement) => { width: number; height: number } | undefined): void {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function read(this: HTMLElement) {
    return Math.round(boxOf(this)?.width ?? 0);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function read(this: HTMLElement) {
    return Math.round(boxOf(this)?.height ?? 0);
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function read(this: HTMLElement) {
    const { width, height } = boxOf(this) ?? { width: 0, height: 0 };
    return new DOMRect(0, 0, width, height);
  });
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
      await layOut(ruler(), { width, height: 300 });
      expect(nameWidth()).toBe(name);
      expect(dayWidth()).toBe(day);
      expect(widthOf(screen.getByRole('columnheader', { name: 'horas' }))).toBe(total);
      expect(widthOf(content())).toBe(day ? '' : '100%');
    });

    it('uses the window until the grid has a width of its own', async () => {
      windowOf(390);
      draw();
      expect(dayWidth()).toBe('136px');
      await layOut(ruler(), { width: 0 });
      expect(dayWidth()).toBe('136px');
      cleanup();
      windowOf(1280);
      draw();
      await layOut(ruler(), { width: 0 });
      expect(nameWidth()).toBe('200px');
    });

    it('keeps its columns while it is hidden', async () => {
      draw();
      await layOut(ruler(), { width: 390 });
      await layOut(ruler(), { width: 0 });
      expect([nameWidth(), dayWidth()]).toEqual(['120px', '136px']);
    });

    it('fits by the reader’s font scale and the theme’s density, and grows its boxes with them', async () => {
      windowOf(1280, 1.5);
      draw();
      await layOut(ruler(), { width: 1280 });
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
      await layOut(ruler(), { width: 1280 });
      const [before, block] = [scroller(), at('block-k1')];
      await layOut(ruler(), { width: 390 });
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

    it('keeps its height while it is hidden', async () => {
      draw();
      await layOut(name().firstElementChild as Element, { width: 116, height: 92 });
      await layOut(name().firstElementChild as Element, { width: 0, height: 0 });
      expect(at('row-ana').style.minHeight).toBe('92px');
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

  describe('the first frame', () => {
    /** Every height of a pane `width` wide, readable in the commit that draws it, and no layout event at all. */
    const pane = (width: number, bia = 40): void =>
      laidOutAtOnce((element) => {
        if (element === ruler()) return { width, height: 0 };
        if (element.parentElement?.getAttribute('role') === 'rowheader') return { width: 100, height: element.textContent?.startsWith('Ana') ? 92.4 : bia };
        if (element === at('row-ana')) return { width, height: Math.max(56, Number.parseFloat(element.style.minHeight) || 0) };
        return element === at('row-bia') ? { width, height: 120 } : undefined;
      });
    const nameHeights = (): string[] => screen.getAllByRole('rowheader').map((name) => (name as HTMLElement).style.minHeight);

    it('has the columns of its own width, both halves of every line level and its day first', () => {
      pane(390);
      draw({ scrollToDay: 2 });
      expect([nameWidth(), dayWidth()]).toEqual(['120px', '136px']);
      expect(at('row-ana').style.minHeight).toBe('92.4px');
      expect(nameHeights()).toEqual(['92.4px', '120px']);
      expect(scrolled()).toBe(2 * 142);
    });

    it('is level again in the same frame when a line grows', () => {
      pane(390);
      const { again } = draw();
      pane(390, 150);
      again({ totalLabel: 'h' });
      expect(at('row-bia').style.minHeight).toBe('150px');
    });

    it('is drawn whole again by the observer itself when it is shown, and not when it is hidden', () => {
      laidOutAtOnce(() => undefined);
      draw({ scrollToDay: 2 });
      act(() => resized(ruler()));
      expect(nameHeights()).toEqual(['', '']);
      pane(390);
      act(() => resized(ruler()));
      expect([nameWidth(), dayWidth(), ...nameHeights()]).toEqual(['120px', '136px', '92.4px', '120px']);
      expect(scrolled()).toBe(2 * 142);
    });

    it('reads a line that changed while it was hidden when it is shown again', () => {
      pane(390);
      const { again } = draw();
      laidOutAtOnce(() => undefined);
      act(() => resized(ruler()));
      again({ totalLabel: 'h' });
      expect(nameHeights()).toEqual(['92.4px', '120px']);
      pane(390, 150);
      act(() => resized(ruler()));
      expect(at('row-bia').style.minHeight).toBe('150px');
    });
  });

  describe('hours on a narrow day', () => {
    const sides = async (width: number): Promise<number[]> => {
      draw();
      await layOut(ruler(), { width });
      const { paddingLeft, paddingRight } = at('block-k1').style;
      cleanup();
      return [paddingLeft, paddingRight].map(Number.parseFloat);
    };

    it.each([
      [900, 10, 14],
      [914, 4, 4],
      [960, 7.29, 7.29],
      [1030, 9, 9],
      [1040, 6.31, 8.83],
      [1280, 10, 14],
    ])('at %i a block gives up only the sides whole hours need', async (width, left, right) => {
      const [start, end] = await sides(width);
      expect(start).toBeCloseTo(left, 1);
      expect(end).toBeCloseTo(right, 1);
    });
  });

  describe('scrollToDay', () => {
    /** Day `day` first after the names, on a 704 pane: 152 and the gap. */
    const placeOf = (day: number): number => day * 158;
    const WEEK_WIDE = reachOf(152, 40);

    it('waits for the grid’s own width, and opens on the day as soon as it is known', async () => {
      draw({ scrollToDay: 2 });
      await layOut(content(), { width: WEEK_WIDE });
      await layOut(scroller(), { width: 558 });
      expect(scrolled()).toBe(0);
      await layOut(ruler(), { width: 704 });
      expect(scrolled()).toBe(placeOf(2));
    });

    it('asks again, once, when a device drops the scroll for days it had not laid out', async () => {
      draw({ scrollToDay: 2 });
      await layOut(ruler(), { width: 704 });
      // The device had nothing to scroll yet.
      scrollByHand(0);
      await layOut(scroller(), { width: 558 });
      // Still the old, shorter days.
      await layOut(content(), { width: 558 });
      expect(scrolled()).toBe(0);
      await layOut(content(), { width: WEEK_WIDE });
      expect(scrolled()).toBe(placeOf(2));
      scrollByHand(20);
      await layOut(content(), { width: WEEK_WIDE + 40 });
      expect(scrolled()).toBe(20);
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

  describe('the day the keyboard reaches', () => {
    const DAY = 158;
    const REACH = reachOf(152, 40);
    const scrollTo = (left: number): void => {
      scrollByHand(left);
      fireEvent.scroll(scroller());
    };
    /** jsdom does not work out `:focus-visible`: the browser's verdict is supplied. */
    const reach = (day: number, how: 'key' | 'mouse' = 'key'): void => {
      const plus = at(`cell-bia-${day}`).querySelector('[role="button"]') as HTMLElement;
      vi.spyOn(plus, 'matches').mockImplementation((selector) => how === 'key' && selector === ':focus-visible');
      fireEvent.focusIn(plus);
    };

    it('comes whole into view with its ring, from either edge', async () => {
      draw({ onCreate: vi.fn() });
      await settle(704, REACH);
      reach(6);
      expect(scrolled()).toBe(7 * DAY - 558);
      fireEvent.scroll(scroller());
      reach(2);
      expect(scrolled()).toBe(2 * DAY - 6);
    });

    it('stays where it is when it is whole already, when a mouse focused it, and when the days fit', async () => {
      draw({ onCreate: vi.fn() });
      await settle(704, REACH);
      scrollTo(100);
      reach(1);
      expect(scrolled()).toBe(100);
      reach(6, 'mouse');
      expect(scrolled()).toBe(100);
      await settle(1280, 1080);
      reach(6);
      expect(scrolled()).toBe(100);
    });
  });
});
