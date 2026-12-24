// @vitest-environment jsdom
/** A scroll bar that comes and goes never sets a scrolling grid or container redrawing without end (FUT-8639). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

/** Each node is as wide as the page unless a test says otherwise; reported on observe, then on a change. */
const page = { width: 505, padded: false };
const own = new Map<Element, number>();
/** With `page.padded`, a node is its own `width`, or its parent's less the parent's side paddings. */
const widthOf = (node: Element): number => {
  const given = own.get(node);
  if (given !== undefined) return given;
  const parent = node.parentElement;
  if (!page.padded || parent === null || parent === document.body) return page.width;
  const set = parseFloat((node as HTMLElement).style.width);
  if (Number.isFinite(set)) return set;
  const around = widthOf(parent);
  const sides = getComputedStyle(parent);
  const px = (value: string) => (parseFloat(value) || 0) * (value.endsWith('%') ? widthOf(parent.parentElement as Element) / 100 : 1);
  const inline = sides.getPropertyValue('padding-inline');
  const start = sides.getPropertyValue('padding-inline-start') || inline;
  const end = sides.getPropertyValue('padding-inline-end') || inline;
  return around - px(start || sides.paddingLeft) - px(end || sides.paddingRight);
};
const observers = new Set<Observer>();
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
  await settle();
};
/** The loop of the ticket: the queried View loses the bar's width whenever the last arrangement was the wide one. */
const feedBack = async (node: () => Element, wide: () => boolean) => {
  for (let i = 0; i < 8; i += 1) await report(node(), wide() ? 490 : 505);
};

beforeEach(() => {
  page.width = 505;
  page.padded = false;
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

it.each(PADDINGS)('lays a grid out in the width its arranging View reports, then redraws no more: %s', async (_name, style) => {
  render(counted(<Grid style={style} />));
  await settle();
  expect(await arrange(490)).toBe(490);
  // React renders once more for the first repeat of a width, never for the next.
  await reportAgain(arranging());
  const settled = commits();
  await reportAgain(arranging());
  expect([used(), commits() - settled]).toEqual([490, 0]);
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

/** Its own child is a grid, whose first frame can be tall enough to bring the bar for two frames. */
const Nests = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button type="button" data-testid="add" onClick={() => setOpen(true)}>add</button>
      {open ? <Box columns={4} gap={1}><i /></Box> : null}
    </>
  );
};

it('ends on the true width after a grid added inside brings the bar and drops it', async () => {
  render(
    <Box scroll columns={4} gap={4} style={{ paddingInline: 0 }}>
      <Grows />
      <Nests />
    </Box>,
  );
  await settle();
  fireEvent.click(screen.getByTestId('add'));
  await arrange(490);
  expect(await arrange(505)).toBe(505);
  await later();
  expect(used()).toBe(505);
});

it('ends on the true width of a page narrowed and widened again two frames apart', async () => {
  startAt(844);
  render(<Grid style={{ paddingInline: 0 }} />);
  await settle();
  await resizePage(390);
  await advance(24);
  await resizePage(844);
  await later();
  expect(used()).toBe(844);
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

type Pads = Pick<React.ComponentProps<typeof Box>, 'pr' | 'style'> & { scroll?: 'end' };
/** `at` stays a column from a query width of `width` up, `over` is a row below one more. */
const Queried = ({ width, scroll = true, ...pads }: Omit<Pads, 'scroll'> & { width: number; scroll?: boolean | 'end' }) => (
  <Box dataTestId="k" container="k" scroll={scroll} {...pads}>
    <Box dataTestId="at" direction="column" below={{ container: 'k', width, direction: 'row' }} />
    <Box dataTestId="over" direction="column" below={{ container: 'k', width: width + 1, direction: 'row' }} />
  </Box>
);
const queried = () => ['at', 'over'].map((id) => getComputedStyle(screen.getByTestId(id)).flexDirection);
const outerNodes = () => [...screen.getByTestId('k').children] as HTMLElement[];
const paddedPage = () => { page.padded = true; };

it.each<[string, Pads, number]>([
  ['paddingInline 16', { style: { paddingInline: 16 } }, 473],
  ['a start beside a p right', { pr: 1, style: { paddingInlineStart: 16 } }, 481],
  ['a percentage', { style: { padding: '10%' } }, 404],
  ['a scroller kept at its end', { scroll: 'end', style: { paddingInline: 16 } }, 473],
])('queries the page less its padding, whatever the arranging View reports: %s', async (_name, pads, width) => {
  paddedPage();
  render(<Queried width={width} {...pads} />);
  await settle();
  await report(screen.getByTestId('at').parentElement as HTMLElement, width - 15);
  expect(queried()).toEqual(['column', 'row']);
});

it('keeps the query probe out of the flow, as wide as the scroller, with no height and no touch', async () => {
  paddedPage();
  render(<Queried width={473} style={{ paddingInline: 16, flexDirection: 'row', gap: 8 }} />);
  await settle();
  const [probe] = outerNodes();
  const { position, height, width, overflowX, pointerEvents } = getComputedStyle(probe as HTMLElement);
  expect([position, height, width, overflowX, pointerEvents]).toEqual(['absolute', '0px', '505px', 'hidden', 'none']);
});

it('probes only a scrolling container that cannot count its width: by its padding, or by no width of its own', async () => {
  const { rerender } = render(<Grid style={{ paddingInline: 16 }} />);
  await settle();
  expect(arranging().parentElement?.parentElement?.parentElement?.children.length).toBe(1);
  rerender(<Queried width={473} style={{ paddingLeft: 16 }} />);
  await settle();
  expect(outerNodes().length).toBe(1);
});

it('redraws nothing for the scroller width until a padding needs it, and has it then', async () => {
  paddedPage();
  const { rerender } = render(counted(<Queried width={473} style={{ paddingLeft: 16, paddingRight: 16 }} />));
  await settle();
  const settled = commits();
  const [scroller] = outerNodes();
  await reportAgain(scroller as HTMLElement);
  expect(commits()).toBe(settled);
  rerender(counted(<Queried width={473} style={{ paddingInline: 16 }} />));
  await settle();
  await report(screen.getByTestId('at').parentElement as HTMLElement, 458);
  expect(queried()).toEqual(['column', 'row']);
});

it('drops the probe with the padding that needed it, and the scroller width with the scroller', async () => {
  const uncounted = { paddingInline: 16 };
  const { rerender } = render(<Queried width={473} style={uncounted} />);
  await settle();
  expect(outerNodes().length).toBe(2);
  rerender(<Queried width={473} style={{ paddingLeft: 16 }} />);
  expect(outerNodes().length).toBe(1);
  rerender(<Queried width={473} scroll={false} style={uncounted} />);
  await settle();
  rerender(<Queried width={473} style={uncounted} />);
  // Before the new scroller reports, there is no width to probe with.
  expect(outerNodes().length).toBe(1);
  await settle();
  expect(outerNodes().length).toBe(2);
});

/** Mounted plain, so react-native-web never measures its outer View once it gains `container`. */
const Gains = ({ style, container }: { style?: Style; container?: string }) => (
  <Box dataTestId="k" container={container} scroll style={style}>
    <Box dataTestId="at" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} />
  </Box>
);

it.each<[string, Style, number, number]>([
  ['no padding', undefined, 505, 505],
  ['a padding it can count', { paddingLeft: 16 }, 530, 514],
])('queries a container gained after the mount without the bar, and never redraws for it: %s', async (_name, style, width, inner) => {
  paddedPage();
  startAt(width);
  const { rerender } = render(counted(<Gains style={style} />));
  await settle();
  rerender(counted(<Gains style={style} container="k" />));
  await settle();
  const at = () => getComputedStyle(screen.getByTestId('at')).flexDirection;
  const node = () => screen.getByTestId('at').parentElement as HTMLElement;
  const settled = commits();
  for (let i = 0; i < 8; i += 1) await report(node(), at() === 'column' ? inner - 15 : inner);
  expect([at(), commits() - settled < 3]).toEqual(['column', true]);
});
