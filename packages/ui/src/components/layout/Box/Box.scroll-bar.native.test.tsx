// @vitest-environment jsdom
/** A scroll bar that comes and goes never sets a scrolling grid or container redrawing without end (FUT-8639). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

/** Each node is as wide as the page unless a test says otherwise; reported on observe, then on a change. */
const page = { width: 505 };
const own = new Map<Element, number>();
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
// A frame 16ms after it is asked for, not on a fake clock's own grid, so each wait lasts the same.
vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 16));
vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return widthOf(this as Element); } });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 150 });

/** Under a frame in all, so what the next report answers is still being laid out. */
const settle = async () => {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => { observers.forEach((one) => one.tick()); await vi.advanceTimersByTimeAsync(2); });
  }
};
type Style = React.ComponentProps<typeof Box>['style'];
const rendered = vi.fn();
const commits = () => rendered.mock.calls.length;
const counted = (ui: React.ReactElement) => <React.Profiler id="box" onRender={rendered}>{ui}</React.Profiler>;

/** A child that grows through its own state: no prop of the box changes. */
const Grows = () => {
  const [open, setOpen] = React.useState(false);
  return <button type="button" data-testid="grows" onClick={() => setOpen(!open)}>{open ? 'more' : 'less'}</button>;
};
const Grid = ({ style, scroll = true, columns = 4 }: { style: Style; scroll?: boolean; columns?: number }) => (
  <Box scroll={scroll} columns={columns} gap={4} style={style}>
    <Grows />
  </Box>
);
const cell = () => screen.getByTestId('grows').parentElement as HTMLElement;
/** The View that arranges the scroller's children, the grid's cells in it. */
const arranging = () => cell().parentElement as HTMLElement;
/** The width a four-column grid laid its cells out in, read back from a cell's share of it. */
const used = () => {
  const gap = parseFloat(getComputedStyle(arranging()).columnGap);
  return Math.round((3 * gap) / (1 - (4 * parseFloat(cell().style.maxWidth)) / 100));
};
const report = async (node: Element, width: number) => {
  own.set(node, width);
  await settle();
};
const arrange = async (width: number) => {
  await report(arranging(), width);
  return used();
};
/** Every node takes the page's new width, what a test gave one of them forgotten. */
const resizePage = async (width: number) => {
  own.clear();
  page.width = width;
  await settle();
};
/** A frame goes by with no report: what follows answers nothing. */
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const later = () => advance(100);
/** The page's width before anything is rendered. */
const startAt = (width: number) => { page.width = width; };
/** The same width of a node reported again, as a height that changed reports it. */
const reportAgain = async (node: Element) => {
  observers.forEach((one) => { if (one.seen.has(node)) one.seen.set(node, -1); });
  // Two steps: the report is taken in the first, so the new wait starts before the old one ends.
  await act(async () => { observers.forEach((one) => one.tick()); await vi.advanceTimersByTimeAsync(1); });
};
/** The loop of the ticket: the arranging View loses the bar's width whenever the last arrangement was the wide one. */
const feedBack = async (node: () => Element, wide: () => boolean) => {
  for (let i = 0; i < 8; i += 1) await report(node(), wide() ? 490 : 505);
};

beforeEach(() => {
  page.width = 505;
  own.clear();
  rendered.mockClear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => { vi.useRealTimers(); });

const PADDINGS: Array<[string, Style]> = [
  ['paddingInline 0', { paddingInline: 0 }],
  ['paddingInline 16', { paddingInline: 16 }],
  ['paddingInlineStart 16', { paddingInlineStart: 16 }],
  ['padding 0%', { padding: '0%' }],
  ['padding 2%', { padding: '2%' }],
  ['paddingStart beside paddingRight', { paddingStart: 16, paddingRight: 0 }],
];

it.each(PADDINGS)('settles a grid on the narrow width while the scroll bar comes and goes: %s', async (_name, style) => {
  render(counted(<Grid style={style} />));
  await settle();
  await feedBack(arranging, () => used() === 505);
  const settled = commits();
  await feedBack(arranging, () => used() === 505);
  expect([used(), commits() - settled]).toEqual([490, 0]);
  expect(settled).toBeLessThan(8);
});

const Container = ({ style, scroll = true }: { style: Style; scroll?: boolean }) => (
  <Box dataTestId="k" container="k" scroll={scroll} style={style}>
    <Box dataTestId="in" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} />
  </Box>
);
const direction = () => getComputedStyle(screen.getByTestId('in')).flexDirection;

it.each(PADDINGS.slice(0, 1).concat(PADDINGS.slice(3, 5)))(
  'queries a container without the bar, as the web does, and never redraws for it: %s',
  async (_name, style) => {
    startAt(525);
    render(counted(<Container style={style} />));
    await settle();
    const node = () => screen.getByTestId('in').parentElement as HTMLElement;
    const settled = commits();
    await feedBack(node, () => direction() === 'column');
    // One redraw at most: the arranging View's width is still kept, and changes nothing here.
    expect([direction(), commits() - settled < 3]).toEqual(['column', true]);
    for (const [width, expected] of [[505, 'column'], [499, 'row'], [501, 'column']] as const) {
      await resizePage(width);
      await report(node(), width - 15);
      expect(direction()).toBe(expected);
    }
  },
);

it('keeps no query width of a box that stopped scrolling', async () => {
  const { rerender } = render(<Container style={{ paddingInline: 0 }} />);
  await settle();
  rerender(<Container style={{ paddingInline: 0 }} scroll={false} />);
  await settle();
  await resizePage(490);
  rerender(<Container style={{ paddingInline: 0 }} />);
  // Before any new report: the box's own width, never the one the gone probe had.
  expect(direction()).toBe('row');
});

it('takes the wider width of a bar that was there first and went, then settles', async () => {
  startAt(490);
  render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  expect([await arrange(505), await arrange(490), await arrange(505)]).toEqual([505, 490, 490]);
});

it('takes a bar that comes back, and one that goes, once a frame has passed', async () => {
  render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  const seen: number[] = [];
  for (const width of [505, 490, 505, 490]) {
    seen.push(await arrange(width));
    await later();
  }
  expect(seen).toEqual([505, 490, 505, 490]);
});

it('takes a narrower width at once, even right after ignoring the wider one', async () => {
  render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  expect([await arrange(490), await arrange(505), await arrange(470), await arrange(490), await arrange(520)])
    .toEqual([490, 490, 470, 470, 520]);
});

it('goes on waiting while the narrowed View is still being laid out', async () => {
  render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  await arrange(490);
  // The same width reported again before the wait is over.
  const node = arranging();
  await advance(14);
  await reportAgain(node);
  await advance(14);
  // Past the first wait, within the one that report started.
  expect(await arrange(505)).toBe(490);
});

it.each<[number, Style]>([
  [4, { paddingInline: 16 }],
  [6, { paddingInline: 16 }],
  [4, { padding: '0%' }],
  [4, { padding: '2%' }],
])('lays %i columns out in the narrow width when the bar comes back: %o', async (columns, style) => {
  render(<Grid style={style} columns={columns} />);
  await settle();
  const widthAt = async (width: number) => {
    await report(arranging(), width);
    await later();
    return cell().getAttribute('style');
  };
  const narrow = await widthAt(490);
  expect(await widthAt(505)).not.toBe(narrow);
  fireEvent.click(screen.getByTestId('grows'));
  expect(await widthAt(490)).toBe(narrow);
});

it('takes a wider width that an earlier step reported, after its columns came late', async () => {
  const Late = ({ columns }: { columns?: number }) => (
    <Box scroll columns={columns} gap={4} style={{ paddingInline: 0 }}>
      <Grows />
    </Box>
  );
  startAt(490);
  const { rerender } = render(<Late />);
  await settle();
  rerender(<Late columns={4} />);
  await settle();
  const seen: number[] = [];
  // The bar goes, comes back beside a narrower page, and goes again.
  for (const width of [505, 475, 490]) {
    await later();
    seen.push(await arrange(width));
  }
  expect(seen).toEqual([505, 475, 490]);
});

it('keeps no width of an arranging View that is gone', async () => {
  const { rerender } = render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  expect(await arrange(505)).toBe(505);
  rerender(<Grid style={{ paddingInline: 0 }} scroll={false} />);
  await settle();
  await resizePage(490);
  rerender(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  expect(used()).toBe(490);
});
