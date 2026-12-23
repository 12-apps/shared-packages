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
const Page = ({ style, scroll = true }: { style: Style; scroll?: boolean }) => (
  <Box dataTestId="k" container="k" scroll={scroll} style={style}>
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
])('settles on the narrow width while the scroll bar comes and goes: %s', async (_name, style) => {
  render(<Page style={style} />);
  await settle();
  // The bar comes (490) and goes again (505): the going answers the narrowing, so it is not taken.
  expect([await arrange(490), await arrange(505)]).toEqual(['row', 'row']);
});

it('takes the wider width of a bar that was there first and went, then settles', async () => {
  page.width = 490;
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  expect([await arrange(505), await arrange(490), await arrange(505)]).toEqual(['column', 'row', 'row']);
});

/** A frame goes by with no report: what follows answers nothing. */
const later = () => act(async () => { await vi.advanceTimersByTimeAsync(100); });

it('takes a bar that comes back, and one that goes, once a frame has passed', async () => {
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  const seen: string[] = [];
  for (const width of [505, 490, 505, 490]) {
    seen.push(await arrange(width));
    await later();
  }
  expect(seen).toEqual(['column', 'row', 'column', 'row']);
});

it('takes a narrower width at once, even right after ignoring the wider one', async () => {
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  expect([await arrange(490), await arrange(505), await arrange(470), await arrange(490), await arrange(520)])
    .toEqual(['row', 'row', 'row', 'row', 'column']);
});

it('goes on waiting while the narrowed View is still being laid out', async () => {
  render(<Page style={{ paddingInline: 0 }} />);
  await settle();
  await arrange(490);
  // The same width reported again, as a height that changed reports it, before the wait is over.
  const node = arranging();
  observers.forEach((one) => { if (one.seen.has(node)) one.seen.set(node, -1); });
  await act(async () => { observers.forEach((one) => one.tick()); await vi.advanceTimersByTimeAsync(1); });
  await act(async () => { await vi.advanceTimersByTimeAsync(19); });
  // Past the first wait, within the one that report started.
  expect(await arrange(505)).toBe('row');
});

/** A child that grows through its own state: no prop of the box changes. */
const Grows = () => {
  const [open, setOpen] = React.useState(false);
  return <button type="button" data-testid="grows" onClick={() => setOpen(!open)}>{open ? 'more' : 'less'}</button>;
};

it.each<[number, Style]>([
  [4, { paddingInline: 16 }],
  [6, { paddingInline: 16 }],
  [4, { padding: '0%' }],
  [4, { padding: '2%' }],
])('lays %i columns out in the narrow width when the bar comes back: %o', async (columns, style) => {
  render(
    <Box scroll columns={columns} gap={4} style={style}>
      <Grows />
    </Box>,
  );
  await settle();
  const cell = () => screen.getByTestId('grows').parentElement as HTMLElement;
  const widthAt = async (width: number) => {
    own.set(cell().parentElement as HTMLElement, width);
    await settle();
    await later();
    return cell().getAttribute('style');
  };
  const narrow = await widthAt(490);
  expect(await widthAt(505)).not.toBe(narrow);
  act(() => screen.getByTestId('grows').click());
  expect(await widthAt(490)).toBe(narrow);
});

it('takes the narrow width of a box that gains its container while scrolling', async () => {
  const Gains = ({ container }: { container?: string }) => (
    <Box dataTestId="k" scroll container={container} style={{ paddingInline: 16 }}>
      <Box dataTestId="in" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} />
    </Box>
  );
  const { rerender } = render(<Gains />);
  await settle();
  rerender(<Gains container="k" />);
  await settle();
  await later();
  expect(await arrange(490)).toBe('row');
});

it('takes a wider width that an earlier step reported, after its container came late', async () => {
  const Late = ({ container }: { container?: string }) => (
    <Box dataTestId="k" scroll container={container} style={{ paddingInline: 0 }}>
      <Box dataTestId="in" direction="column" below={{ container: 'k', width: 485, direction: 'row' }} />
    </Box>
  );
  page.width = 490;
  const { rerender } = render(<Late />);
  await settle();
  rerender(<Late container="k" />);
  await settle();
  const seen: string[] = [];
  // The bar goes, comes back beside a narrower page, and goes again.
  for (const width of [505, 475, 490]) {
    await later();
    seen.push(await arrange(width));
  }
  expect(seen).toEqual(['column', 'row', 'column']);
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
