import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { LayoutRectangle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tabs } from './Tabs.native';
import type { TabItem, TabsProps } from './Tabs.types.native';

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

/** A strip laid out and swiped to 500, where `z` is in view, away from both edges. */
function swiped() {
  const view = render(strip());
  layTabs(ROW);
  layStrip();
  fireEvent.scroll(scroller(), { target: { scrollLeft: 500 } });
  scroll.mockClear();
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
  it('counts on the new axis from 0, and knows every tab there', () => {
    const { rerender } = swiped();
    rerender(strip({ orientation: 'vertical' }));
    layTabs(COLUMN);
    layStrip();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 448, behavior: 'auto' });
    // `a` is laid out the same on both axes.
    rerender(strip({ orientation: 'vertical', value: 'a' }));
    expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 0, behavior: 'smooth' });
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

describe('Tabs (native): the same scroller', () => {
  it('is not pulled back from a swipe by a new render or the same layout again', () => {
    const { rerender } = swiped();
    fireEvent.scroll(scroller(), { target: { scrollLeft: 0 } });
    rerender(strip({ variant: 'underline', items: [...items] }));
    layTabs(ROW, tell);
    tell(scroller(), WINDOW);
    expect(scroll).not.toHaveBeenCalled();
  });
});
