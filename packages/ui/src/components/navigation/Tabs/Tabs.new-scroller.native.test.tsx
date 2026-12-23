import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { UIManager, type LayoutRectangle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tabs } from './Tabs.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
import { measureLayoutLate } from '../../../__tests__/device-host.native';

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

/** Draws the tabs there: what each answers when it is asked for its place. No layout is reported. */
function draw(layouts: Record<string, LayoutRectangle>): void {
  Object.entries(layouts).forEach(([id, { x, y, width, height }]) => {
    const box = new DOMRect(x, y, width, height);
    Object.defineProperty(document.getElementById(`tab-${id}`), 'getBoundingClientRect', { configurable: true, value: () => box });
  });
}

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
  it('counts on the new axis from 0, and knows every tab there', async () => {
    const { rerender } = swiped();
    rerender(strip({ orientation: 'vertical' }));
    layTabs(COLUMN);
    layStrip();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 448, behavior: 'auto' });
    draw({ a: down(0) });
    rerender(strip({ orientation: 'vertical', value: 'a' }));
    await waitFor(() => expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 0, behavior: 'smooth' }));
  });

  it('and back', () => {
    const { rerender } = swiped();
    rerender(strip({ orientation: 'vertical' }));
    layTabs(COLUMN);
    layStrip();
    fireEvent.scroll(scroller(), { target: { scrollTop: 500 } });
    rerender(strip());
    layTabs(ROW);
    layStrip();
    expect(scroll.mock.calls).toEqual([
      [{ left: 0, top: 448, behavior: 'auto' }],
      [{ left: 380, top: 0, behavior: 'auto' }],
    ]);
  });
});

describe('Tabs (native): the keyboard focus when the strip turns', () => {
  const tab = (index: number): HTMLElement => screen.getByTestId(`strip-tab-${index}`);
  /** Through the prototype, as in Tabs.native.test.tsx: the flakiness lint crashes on `act(() => x.focus())`. */
  const focusOn = (index: number): void =>
    act(() => HTMLElement.prototype.focus.call(tab(index)));

  it.each([
    ['the selected tab', 2],
    ['another tab', 1],
  ])('stays on %s, both ways, and does not scroll the page', async (_name, index) => {
    const { rerender } = swiped();
    focusOn(index);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(strip({ orientation: 'vertical' }));
    await waitFor(() => expect(tab(index)).toHaveFocus());
    rerender(strip());
    await waitFor(() => expect(tab(index)).toHaveFocus());
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }], [{ preventScroll: true }]]);
    focus.mockRestore();
  });

  it('is not taken when no tab has it', async () => {
    const { rerender } = swiped();
    focusOn(2);
    act(() => tab(2).blur());
    rerender(strip({ orientation: 'vertical' }));
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it('is not taken for a tab that lost it with an earlier scroller', async () => {
    const { rerender } = swiped();
    focusOn(2);
    rerender(strip({ scrollable: false }));
    await waitFor(() => expect(document.body).toHaveFocus());
    rerender(strip({ scrollable: false, orientation: 'vertical' }));
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});

describe('Tabs (native): the keyboard focus inside a tab when the strip turns', () => {
  /** A tab with a control of the consumer's in its icon and a close button. */
  const icon = <button type="button">Ajuda</button>;
  const closable = (): TabItem[] => items.map((item) => (item.id === 'b' ? { ...item, icon, closable: true } : { ...item, closable: true }));
  const inside = (name: string): HTMLElement => within(screen.getByTestId('strip-tab-1')).getByRole('button', { name });
  const focusOn = (node: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(node));
  const turned = { items: closable(), orientation: 'vertical' } as const;

  function focusedInside(name: string) {
    const view = render(strip({ items: closable() }));
    focusOn(inside(name));
    return view;
  }

  it.each(['Fechar', 'Ajuda'])('stays on "%s", both ways, and does not scroll the page', async (name) => {
    const { rerender } = focusedInside(name);
    const before = inside(name);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(strip(turned));
    expect(inside(name)).not.toBe(before);
    await waitFor(() => expect(inside(name)).toHaveFocus());
    rerender(strip({ items: closable() }));
    await waitFor(() => expect(inside(name)).toHaveFocus());
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }], [{ preventScroll: true }]]);
    focus.mockRestore();
  });

  it('follows it from the close button to its tab', async () => {
    const { rerender } = focusedInside('Fechar');
    focusOn(screen.getByTestId('strip-tab-1'));
    rerender(strip(turned));
    await waitFor(() => expect(screen.getByTestId('strip-tab-1')).toHaveFocus());
  });

  it('stays on it when only the window lost the focus', async () => {
    const { rerender } = focusedInside('Fechar');
    fireEvent.blur(inside('Fechar'));
    rerender(strip(turned));
    await waitFor(() => expect(inside('Fechar')).toHaveFocus());
  });

  it('is not taken once the focus has left the strip', async () => {
    const { rerender } = focusedInside('Fechar');
    act(() => inside('Fechar').blur());
    rerender(strip(turned));
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it('is not taken for a close button that went away before the turn', async () => {
    const { rerender } = focusedInside('Fechar');
    const open = closable().map((item) => ({ ...item, closable: false }));
    rerender(strip({ items: open }));
    await waitFor(() => expect(document.body).toHaveFocus());
    rerender(strip({ items: closable() }));
    rerender(strip(turned));
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it('leaves the arrows to the tabs: one pressed on a close button moves nothing', async () => {
    focusedInside('Fechar');
    fireEvent.keyDown(inside('Fechar'), { key: 'ArrowRight' });
    await waitFor(() => expect(inside('Fechar')).toHaveFocus());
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
    ['another tab is selected', { value: 'a' }],
    ['nothing is selected', { value: false }],
    ['the strip stops scrolling', { value: 'z', scrollable: false }],
    ['the strip turns', { value: 'z', orientation: 'vertical' }],
  ] as const)('says where it is too late once %s', (_name, props) => {
    const { rerender } = grown();
    rerender(strip({ value: 'z' }));
    rerender(strip(props));
    settled();
    expect(scroll).not.toHaveBeenCalled();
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
