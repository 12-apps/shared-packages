import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { UIManager, type LayoutRectangle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tabs } from './Tabs.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
import { measureInWindowLate, measureLayoutLate } from '../../../__tests__/device-host.native';

const items: TabItem[] = [
  { id: 'a', label: 'Itens', content: null },
  { id: 'b', label: 'Pagamento', content: null },
  { id: 'z', label: 'Notas', content: null },
];

const strip = (props: Partial<TabsProps> = {}): React.JSX.Element => (
  <Tabs closeTabLabel="Fechar" value="z" onChange={() => {}} items={items} dataTestId="strip" scrollable {...props} />
);

const scroller = (): HTMLElement => screen.getByTestId('strip-list').firstElementChild as HTMLElement;

/** jsdom measures nothing, so each layout is handed in. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: LayoutRectangle } }) => void };
function tell(node: HTMLElement, layout: LayoutRectangle): void {
  act(() => (node as LaidOut).__reactLayoutHandler?.({ nativeEvent: { layout } }));
}

/** As on a device, a view hears of a layout only when it is not the one it has. */
const known = new WeakMap<HTMLElement, string>();
function layOut(node: HTMLElement, layout: LayoutRectangle): void {
  if (known.get(node) === JSON.stringify(layout)) return;
  known.set(node, JSON.stringify(layout));
  tell(node, layout);
}

const across = (x: number): LayoutRectangle => ({ x, y: 0, width: 100, height: 48 });
const down = (y: number): LayoutRectangle => ({ x: 0, y, width: 100, height: 48 });
const WINDOW: LayoutRectangle = { x: 0, y: 0, width: 320, height: 200 };

const layTabs = (layouts: LayoutRectangle[], lay = layOut): void => layouts.forEach((layout, index) => lay(screen.getByTestId(`strip-tab-${index}`), layout));
const layStrip = (layout = WINDOW): void => layOut(scroller(), layout);

const ROW = [across(0), across(300), across(600)];
const COLUMN = [down(0), down(300), down(600)];

let scroll: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scroll });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'scroll');
});

/** What a node answers when it is asked for its box. No layout is reported. */
function box(node: HTMLElement | null, { x, y, width, height }: LayoutRectangle): void {
  Object.defineProperty(node, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect(x, y, width, height) });
}

/** Draws the tabs there. */
const draw = (layouts: Record<string, LayoutRectangle>): void =>
  Object.entries(layouts).forEach(([id, layout]) => box(document.getElementById(`tab-${id}`), layout));

/** Lets a tab that was asked for its place answer. */
const settled = (): void => act(() => void vi.runAllTimers());

/** Suspends while it is given a promise that has not settled, as a sibling that loads. */
function Loads({ until }: { until: Promise<void> | null }): null {
  if (until) React.use(until);
  return null;
}

/** A promise and what settles it. */
function deferred(): { until: Promise<void>; settle: () => void } {
  const waiting: Array<() => void> = [];
  const until = new Promise<void>((resolve) => {
    waiting.push(resolve);
  });
  return { until, settle: () => waiting.forEach((resolve) => resolve()) };
}

/** Lays the strip out and swipes it. */
function swipe(scrollLeft: number): void {
  layTabs(ROW);
  layStrip();
  fireEvent.scroll(scroller(), { target: { scrollLeft } });
  scroll.mockClear();
}

/** A strip laid out and swiped to 500, where `z` is in view, away from both edges. */
function swiped() {
  const view = render(strip());
  swipe(500);
  return view;
}

/** The same strip after `scrollable` went off and on: another scroller, at 0. */
function replaced() {
  const view = swiped();
  const old = scroller();
  view.rerender(strip({ scrollable: false }));
  layTabs(ROW);
  view.rerender(strip());
  expect(scroller()).not.toBe(old);
  return view;
}

describe('Tabs (native): a new scroller starts at 0', () => {
  it.each([
    ['the tabs first', [() => layTabs(ROW), () => layStrip()]],
    ['the strip first', [() => layStrip(), () => layTabs(ROW)]],
  ])('brings the selected tab into view at once when scrollable comes back, laid out %s', (_name, layouts) => {
    replaced();
    layouts.forEach((lay) => lay());
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 380, top: 0, behavior: 'auto' });
  });

  it('waits for its own length, not the old one', () => {
    replaced();
    layTabs(ROW);
    layStrip({ ...WINDOW, width: 500 });
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 200, top: 0, behavior: 'auto' });
  });

  it('waits for its own tabs, not where they were', () => {
    replaced();
    layStrip();
    layTabs([across(0), across(300), across(900)]);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 680, top: 0, behavior: 'auto' });
  });
});

describe('Tabs (native): turned to the other orientation', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const ON_ROW = { a: across(0), b: across(300), z: across(600) };
  const ON_COLUMN = { a: down(0), b: down(300), z: down(600) };
  const START = { left: 0, top: 0, behavior: 'auto' };
  /** The strip and its tabs as they are after the turn. Neither reports a layout. */
  const turnedTo = (places: Record<string, LayoutRectangle>): void => {
    box(scroller(), WINDOW);
    draw(places);
  };

  it.each([
    ['vertical', 'horizontal', ROW, ON_COLUMN, { left: 0, top: 448, behavior: 'auto' }],
    ['horizontal', 'vertical', COLUMN, ON_ROW, { left: 380, top: 0, behavior: 'auto' }],
  ] as const)('to %s: shows the selected tab at once in the same scroller, from 0, when nothing reports a layout', (to, from, before, after, target) => {
    const { rerender } = render(strip({ orientation: from }));
    const kept = scroller();
    layTabs([...before]);
    layStrip();
    fireEvent.scroll(kept, { target: { scrollLeft: 500, scrollTop: 500 } });
    scroll.mockClear();
    turnedTo(after);
    rerender(strip({ orientation: to }));
    expect(scroller()).toBe(kept);
    expect(scroll.mock.calls).toEqual([[START], [target]]);
  });

  it.each([
    ['the selected tab is in view there', 'a'],
    ['nothing is selected', false],
  ] as const)('is at 0 on both axes when %s', (_name, value) => {
    const { rerender } = render(strip({ value }));
    swipe(500);
    turnedTo(ON_COLUMN);
    rerender(strip({ value, orientation: 'vertical' }));
    expect(scroll).toHaveBeenCalledExactlyOnceWith(START);
  });

  it('does not count with the size the strip had on the other axis', () => {
    const { rerender } = swiped();
    draw(ON_COLUMN);
    rerender(strip({ orientation: 'vertical' }));
    expect(scroll).toHaveBeenCalledExactlyOnceWith(START);
    layStrip({ ...WINDOW, height: 100 });
    expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 548, behavior: 'auto' });
  });

  it('does not count with where the tab was on the other axis', () => {
    const { rerender } = swiped();
    box(scroller(), WINDOW);
    screen.getByTestId('strip-tab-2').style.display = 'none';
    rerender(strip({ orientation: 'vertical' }));
    expect(scroll).toHaveBeenCalledExactlyOnceWith(START);
  });

  it('shows only the tab selected last when the strip says its size late', () => {
    vi.useFakeTimers();
    measureInWindowLate();
    const { rerender } = swiped();
    turnedTo(ON_COLUMN);
    rerender(strip({ orientation: 'vertical' }));
    rerender(strip({ orientation: 'vertical', value: 'b' }));
    settled();
    expect(scroll.mock.calls).toEqual([[START], [{ left: 0, top: 148, behavior: 'auto' }]]);
  });

  it('asks the strip for its size once, so a tab selected later is not shown where it was', () => {
    vi.useFakeTimers();
    measureInWindowLate();
    measureLayoutLate();
    const { rerender } = render(strip({ value: 'a' }));
    layStrip();
    turnedTo(ON_COLUMN);
    rerender(strip({ value: 'a', orientation: 'vertical' }));
    layTabs(COLUMN);
    settled();
    const [a, b, z] = items as [TabItem, TabItem, TabItem];
    const reordered: Partial<TabsProps> = { items: [a, z, b], orientation: 'vertical' };
    rerender(strip({ ...reordered, value: 'a' }));
    draw({ z: down(100), b: down(300) });
    settled();
    rerender(strip({ ...reordered, value: 'z' }));
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(START);
  });
});

describe('Tabs (native): the keyboard focus when the strip turns', () => {
  /** `b` has a control of the consumer's in its icon and a close button. */
  const icon = <button type="button">Ajuda</button>;
  const closable = (own: Partial<TabItem> = {}): TabItem[] => items.map((item) => (item.id === 'b' ? { ...item, icon, closable: true, ...own } : item));
  const tab = (index: number): HTMLElement => screen.getByTestId(`strip-tab-${index}`);
  const inside = (name: string): HTMLElement => within(tab(1)).getByRole('button', { name });
  /** Through the prototype, as in Tabs.native.test.tsx: the flakiness lint crashes on `act(() => x.focus())`. */
  const focusOn = (node: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(node));

  it.each([
    ['the selected tab', () => tab(2)],
    ['another tab', () => tab(1)],
    ['a close button', () => inside('Fechar')],
    ['a control in an icon', () => inside('Ajuda')],
  ])('stays on %s, both ways', async (_name, target) => {
    const { rerender } = render(strip({ items: closable() }));
    const held = target();
    focusOn(held);
    rerender(strip({ items: closable(), orientation: 'vertical' }));
    await waitFor(() => expect(held).toHaveFocus());
    rerender(strip({ items: closable() }));
    await waitFor(() => expect(held).toHaveFocus());
  });

  it.each([
    ['gains a count', {}, { count: { value: 3 } }],
    ['loses its icon', {}, { icon: undefined }],
    ['gains an icon', { icon: undefined }, {}],
  ])('stays on a close button when its tab %s in the turn', async (_name, before, after) => {
    const { rerender } = render(strip({ items: closable(before) }));
    const held = inside('Fechar');
    focusOn(held);
    rerender(strip({ items: closable(after), orientation: 'vertical' }));
    await waitFor(() => expect(held).toHaveFocus());
  });

  it.each([
    ['a tab', () => tab(1)],
    ['a close button', () => inside('Fechar')],
  ])('goes from %s to a field that takes it in the turn', async (_name, target) => {
    const page = (turned: boolean): React.JSX.Element => (
      <>
        {turned ? <input autoFocus aria-label="Busca" /> : null}
        {strip({ items: closable(), orientation: turned ? 'vertical' : 'horizontal' })}
      </>
    );
    const { rerender } = render(page(false));
    focusOn(target());
    rerender(page(true));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Busca' })).toHaveFocus());
  });

  it('is not taken when nothing in the strip has it', async () => {
    const { rerender } = render(strip({ items: closable() }));
    rerender(strip({ items: closable(), orientation: 'vertical' }));
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});

describe('Tabs (native): the same scroller', () => {
  it('is not pulled back from a swipe by a new render or the same layout again', () => {
    const { rerender } = swiped();
    fireEvent.scroll(scroller(), { target: { scrollLeft: 0 } });
    rerender(strip({ variant: 'underline', items: [...items] }));
    layTabs(ROW, tell);
    tell(scroller(), WINDOW);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('is not pulled back from a swipe when a Suspense boundary hides it and shows it again', async () => {
    const page = (until: Promise<void> | null): React.JSX.Element => (
      <React.Suspense fallback={null}>
        {strip()}
        <Loads until={until} />
      </React.Suspense>
    );
    const { rerender } = render(page(null));
    swipe(0);
    const kept = scroller();
    const { until, settle } = deferred();
    await act(async () => rerender(page(until)));
    await waitFor(() => expect(kept).not.toBeVisible());
    await act(async () => settle());
    expect(scroller()).toBe(kept);
    expect(kept).toBeVisible();
    layTabs(ROW, tell);
    tell(kept, WINDOW);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('still knows where every tab is after a Suspense boundary shows it again', async () => {
    const page = (until: Promise<void> | null, value: string): React.JSX.Element => (
      <React.Suspense fallback={null}>
        {strip({ value })}
        <Loads until={until} />
      </React.Suspense>
    );
    const { rerender } = render(page(null, 'a'));
    swipe(500);
    const { until, settle } = deferred();
    await act(async () => rerender(page(until, 'a')));
    await act(async () => settle());
    draw({ b: across(300) });
    rerender(page(null, 'b'));
    await waitFor(() => expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 300, top: 0, behavior: 'smooth' }));
  });
});

describe('Tabs (native): a tab that moved and kept its size', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    measureLayoutLate();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** `a` grew by 200, and only `a` reported it. */
  const GROWN = { a: { ...across(0), width: 300 }, b: across(500), z: across(800) };
  const REVERSED = { z: across(0), b: across(300), a: across(600) };
  const reversed = [...items].reverse();

  /** A strip at 0 in which `a` then grew. */
  function grown(props: Partial<TabsProps> = {}) {
    const view = render(strip({ value: 'a', ...props }));
    swipe(0);
    layOut(screen.getByTestId('strip-tab-0'), GROWN.a);
    draw(GROWN);
    settled();
    scroll.mockClear();
    return view;
  }

  it('is shown where it is now when it is selected after an earlier tab grew', () => {
    const { rerender } = grown();
    rerender(strip({ value: 'z' }));
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 580, top: 0, behavior: 'smooth' });
  });

  it('is shown where it is now when it is selected after the tabs were reordered', () => {
    const { rerender } = render(strip());
    swipe(500);
    rerender(strip({ items: reversed }));
    draw(REVERSED);
    rerender(strip({ items: reversed, value: 'a' }));
    settled();
    expect(scroll).not.toHaveBeenCalled();
    rerender(strip({ items: reversed, value: 'z' }));
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 0, behavior: 'smooth' });
  });

  it.each([
    ['horizontal', GROWN, { ...WINDOW, width: 400 }, { left: 500, top: 0 }],
    ['vertical', { a: { ...down(0), height: 300 }, b: down(500), z: down(800) }, { ...WINDOW, height: 100 }, { left: 0, top: 748 }],
  ] as const)('is shown where it is now when the %s strip changes size', (orientation, places, size, target) => {
    render(strip({ orientation }));
    layTabs(orientation === 'vertical' ? COLUMN : ROW);
    layStrip();
    settled();
    scroll.mockClear();
    draw(places);
    layStrip(size);
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ ...target, behavior: 'smooth' });
  });

  it('is shown where it is now when it changes size itself', () => {
    grown({ value: 'z' });
    layOut(screen.getByTestId('strip-tab-2'), { ...across(800), width: 150 });
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 630, top: 0, behavior: 'smooth' });
  });

  it.each([
    ['another tab is selected', { value: 'a' }, []],
    ['nothing is selected', { value: false }, []],
    ['the strip stops scrolling', { value: 'z', scrollable: false }, []],
    ['the strip turns', { value: 'z', orientation: 'vertical' }, [[{ left: 0, top: 0, behavior: 'auto' }]]],
  ] as const)('says where it is too late once %s', (_name, props, calls) => {
    const { rerender } = grown();
    rerender(strip({ value: 'z' }));
    rerender(strip(props));
    settled();
    expect(scroll.mock.calls).toEqual(calls);
  });

  it('is shown when it reports the new place itself, once', () => {
    swiped();
    settled();
    layOut(screen.getByTestId('strip-tab-2'), GROWN.z);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 580, top: 0, behavior: 'smooth' });
    fireEvent.scroll(scroller(), { target: { scrollLeft: 0 } });
    tell(screen.getByTestId('strip-tab-2'), GROWN.z);
    settled();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('is not shown for the layouts of other tabs alone, nor by a swipe or a render', () => {
    const { rerender } = swiped();
    settled();
    fireEvent.scroll(scroller(), { target: { scrollLeft: 0 } });
    layTabs([GROWN.a, GROWN.b]);
    draw(GROWN);
    rerender(strip({ items: [...items] }));
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('is not shown for a reorder that keeps the selection and reports nothing', () => {
    const { rerender } = swiped();
    settled();
    rerender(strip({ items: reversed }));
    draw(REVERSED);
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('has no place to show while it is not drawn', () => {
    const { rerender } = grown();
    draw({ z: { x: 0, y: 0, width: 0, height: 0 } });
    rerender(strip({ value: 'z' }));
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('counts from the content, not from the window, in a strip that is scrolled', () => {
    const { rerender } = grown();
    swipe(100);
    const content = scroller().firstElementChild as HTMLElement;
    Object.defineProperty(content, 'getBoundingClientRect', { value: () => new DOMRect(-60, 0, 1000, 48) });
    // 40 from the window's left edge to the strip's, and 100 scrolled away.
    draw({ z: across(740) });
    rerender(strip({ value: 'z' }));
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 580, top: 0, behavior: 'smooth' });
  });

  it('is shown where it last said it was when it cannot be measured', () => {
    const { rerender } = grown();
    screen.getByTestId('strip-tab-2').style.display = 'none';
    rerender(strip({ value: 'z' }));
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 380, top: 0, behavior: 'smooth' });
  });

  it('moves nothing when it cannot be measured and is no longer selected', () => {
    const { rerender } = grown();
    screen.getByTestId('strip-tab-2').style.display = 'none';
    rerender(strip({ value: 'z' }));
    rerender(strip({ value: 'a' }));
    swipe(150);
    settled();
    // `a` is shown again; `z`, whose answer comes first, is not.
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 0, behavior: 'smooth' });
  });

  it('is asked with `measureLayout` alone: `measure` says 0, 0 on the old architecture of Android', () => {
    const measure = vi.spyOn(UIManager, 'measure').mockImplementation((_node, answer) => answer(0, 0, 100, 48, 0, 0));
    const { rerender } = grown();
    rerender(strip({ value: 'z' }));
    settled();
    expect(measure).not.toHaveBeenCalled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 580, top: 0, behavior: 'smooth' });
  });
});
