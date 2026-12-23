// @vitest-environment jsdom
/** A scroll bar that comes and goes never sets a scrolling container redrawing without end (FUT-8639). */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

/** Each node is as wide as the page unless a test says otherwise; reported on observe, then on a change. */
let page: { width: number };
let own: Map<Element, number>;
const widthOf = (node: Element) => own.get(node) ?? page.width;
const observers = new Set<{ tick: () => void }>();
class Observer {
  seen = new Map<Element, number>();
  constructor(private readonly report: (entries: Array<{ target: Element }>) => void) { observers.add(this); }
  observe(node: Element) { this.seen.set(node, -1); }
  unobserve(node: Element) { this.seen.delete(node); }
  disconnect() { this.seen.clear(); }
  tick() {
    const changed = [...this.seen].filter(([node, last]) => last !== widthOf(node)).map(([target]) => ({ target }));
    changed.forEach(({ target }) => this.seen.set(target, widthOf(target)));
    if (changed.length > 0) this.report(changed);
  }
}
vi.stubGlobal('ResizeObserver', Observer);
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return widthOf(this as Element); } });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 150 });

const settle = async () => {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => { observers.forEach((one) => one.tick()); await vi.advanceTimersByTimeAsync(5); });
  }
};
type Style = React.ComponentProps<typeof Box>['style'];
const Page = ({ style, p, scroll = true }: { style: Style; p?: 0 | 4; scroll?: boolean }) => (
  <Box dataTestId="k" container="k" scroll={scroll} p={p} style={style}>
    <Box dataTestId="in" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} />
  </Box>
);
/** The View that arranges the scroller's children, and what its width made of them. */
const arranging = () => screen.getByTestId('in').parentElement as HTMLElement;
const direction = () => getComputedStyle(screen.getByTestId('in')).flexDirection;
const report = async (node: Element, width: number) => {
  own.set(node, width);
  await settle();
  return direction();
};
const arrange = (width: number) => report(arranging(), width);
/** Every node takes the page's new width, what a test gave one of them forgotten. */
const resizePage = async (width: number) => {
  own.clear();
  page.width = width;
  await settle();
};

beforeEach(() => {
  page = { width: 505 };
  own = new Map();
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

it.each<[string, Style]>([
  ['paddingInline 0', { paddingInline: 0 }],
  ['paddingInline 16', { paddingInline: 16 }],
  ['paddingInlineStart 16', { paddingInlineStart: 16 }],
  ['padding 0%', { padding: '0%' }],
  ['paddingStart beside paddingRight', { paddingStart: 16, paddingRight: 0 }],
])('settles while the scroll bar comes and goes: %s', async (_name, style) => {
  render(<Page style={style} />);
  await settle();
  // The first turn each way is taken: nothing tells a bar apart from a real narrowing until it goes.
  for (const width of [505, 490, 505]) await arrange(width);
  expect([await arrange(490), await arrange(505), await arrange(490)]).toEqual(['column', 'column', 'column']);
});

it('takes the wider width of a scroll bar that was there first and went', async () => {
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  const seen = [await arrange(490), await arrange(505), await arrange(490)];
  expect(seen).toEqual(['row', 'column', 'column']);
});

/** A bar that went: the arranging View widened from 490, so a 490 is ignored until something else changes. */
const widened = async () => {
  await arrange(490);
  expect(await arrange(505)).toBe('column');
  expect(await arrange(490)).toBe('column');
};

it.each<[string, React.ComponentProps<typeof Page>]>([
  ['a style padding', { style: { paddingInline: 16 } }],
  ['a p prop', { style: { paddingInline: 0 }, p: 4 }],
])('takes the last report once %s changes', async (_name, next) => {
  const { rerender } = render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  await widened();
  rerender(<Page {...next} />);
  await settle();
  expect(direction()).toBe('row');
});

it.each(['the scroller first', 'the arranging View first'])('takes a width it ignored once the scroller narrows, reported %s', async (order) => {
  render(<Page style={{ padding: '0%' }} />);
  await settle();
  await widened();
  own.set(arranging(), 505);
  await settle();
  const scroller = screen.getByTestId('k-viewport');
  const steps: Array<[Element, number]> = [[scroller, 480], [arranging(), 490]];
  if (order === 'the arranging View first') steps.reverse();
  for (const [node, width] of steps) await report(node, width);
  expect(direction()).toBe('row');
});

it('takes each new narrower width where nothing widened it', async () => {
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  const seen = [await arrange(505), await arrange(490), await arrange(520), await arrange(470)];
  expect(seen).toEqual(['column', 'row', 'column', 'row']);
});

it('keeps no width of an arranging View that is gone', async () => {
  const { rerender } = render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  expect(await arrange(505)).toBe('column');
  rerender(<Page style={{ paddingInline: 0 }} scroll={false} />);
  await settle();
  await resizePage(490);
  rerender(<Page style={{ paddingInline: 0 }} />);
  await settle();
  expect(direction()).toBe('row');
});
