/** A grid or container `Box` that stops scrolling keeps being measured, whichever way it mounted (FUT-8210). */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

/** Reports only what is observed: once on observe, then on a size change, as a browser does. */
const page = { width: 600 };
const observers = new Set<{ tick: () => void }>();
class Observer {
  seen = new Map<Element, number>();
  constructor(private readonly report: (entries: Array<{ target: Element }>) => void) { observers.add(this); }
  observe(node: Element) { this.seen.set(node, -1); }
  unobserve(node: Element) { this.seen.delete(node); }
  disconnect() { this.seen.clear(); }
  tick() {
    const changed = [...this.seen].filter(([, last]) => last !== page.width).map(([target]) => ({ target }));
    changed.forEach(({ target }) => this.seen.set(target, page.width));
    if (changed.length > 0) this.report(changed);
  }
}
vi.stubGlobal('ResizeObserver', Observer);
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => page.width });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 300 });

const resize = (width: number) => { page.width = width; };
const settle = async () => {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => { observers.forEach((one) => one.tick()); await vi.advanceTimersByTimeAsync(5); });
  }
};
const basis = () => (screen.getByTestId('a').parentElement as HTMLElement).style.flexBasis;
const Grid = (props: Partial<React.ComponentProps<typeof Box>>) => <Box columns={2} {...props}><i data-testid="a" /><i /></Box>;
const Container = ({ scroll, style }: { scroll: boolean; style?: React.ComponentProps<typeof Box>['style'] }) => (
  <Box container="k" scroll={scroll} style={style}><Box dataTestId="in" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} /></Box>
);

beforeEach(() => {
  page.width = 600;
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

it.each([['alone', {}], ['with the caller\'s onLayout', { onLayout: () => undefined }]])('keeps its columns when scroll goes off, %s', async (_name, props) => {
  const { rerender } = render(<Grid scroll {...props} />);
  await settle();
  expect(basis()).toBe('49.75%');
  rerender(<Grid scroll={false} {...props} />);
  await settle();
  expect(basis()).toBe('49.75%');
});

it.each([false, true])('reads the width of a resize that came while it scrolled, mounted with scroll %s', async (mounted) => {
  const { rerender } = render(<Container scroll={mounted} />);
  await settle();
  rerender(<Container scroll />);
  await settle();
  resize(400);
  await settle();
  rerender(<Container scroll={false} />);
  await settle();
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});

it.each([false, true])('calls the caller\'s onLayout once per layout across the toggle, mounted with scroll %s', async (mounted) => {
  const onLayout = vi.fn();
  const { rerender } = render(<Grid scroll={mounted} onLayout={onLayout} />);
  await settle();
  rerender(<Grid scroll={!mounted} onLayout={onLayout} />);
  await settle();
  expect(onLayout).toHaveBeenCalledTimes(1);
  resize(400);
  await settle();
  expect(onLayout).toHaveBeenCalledTimes(2);
});

it('follows its own width once it has stopped scrolling', async () => {
  const { rerender } = render(<Container scroll />);
  await settle();
  rerender(<Container scroll={false} />);
  await settle();
  resize(400);
  await settle();
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});

it('keeps its columns on the first frame after scroll goes on', async () => {
  const { rerender } = render(<Grid />);
  await settle();
  rerender(<Grid scroll />);
  expect(basis()).toBe('49.75%');
});

it('keeps its first frame at the drawn width after on, off, resize, on', async () => {
  const { rerender } = render(<Container scroll />);
  await settle();
  rerender(<Container scroll={false} />);
  await settle();
  resize(400);
  await settle();
  rerender(<Container scroll />);
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});

it('keeps no width from the last scroll for a padding it cannot count', async () => {
  const style = { padding: '0%' as const };
  const { rerender } = render(<Container scroll style={style} />);
  await settle();
  rerender(<Container scroll={false} style={style} />);
  await settle();
  resize(400);
  await settle();
  rerender(<Container scroll style={style} />);
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});

it.each([
  ['a style padding', { style: { paddingHorizontal: 100 } }],
  ['a logical style padding', { style: { paddingStart: 100 } }],
  ['a p', { p: 25 }],
  ['a border', { bordered: true }],
])('draws the new width on the first frame %s changes a scrolling grid', async (_name, change) => {
  // What the same box draws without `scroll`, where the width is its frame less its insets.
  const still = render(<Grid gap={2} {...change} />);
  await settle();
  const drawn = basis();
  still.unmount();
  const { rerender } = render(<Grid scroll gap={2} />);
  await settle();
  expect(basis()).not.toBe(drawn);
  rerender(<Grid scroll gap={2} {...change} />);
  expect(basis()).toBe(drawn);
});

const Sometimes = ({ named, onLayout }: { named: boolean; onLayout?: () => void }) => (
  <Box scroll container={named ? 'k' : undefined} onLayout={onLayout}><Box dataTestId="in" direction="column" below={{ container: 'k', width: 500, direction: 'row' }} /></Box>
);

it('reads its width of today when it gets its container back after a resize', async () => {
  const onLayout = () => undefined;
  const { rerender } = render(<Sometimes named onLayout={onLayout} />);
  await settle();
  rerender(<Sometimes named={false} onLayout={onLayout} />);
  await settle();
  resize(400);
  await settle();
  rerender(<Sometimes named onLayout={onLayout} />);
  await settle();
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});

it('is measured when a scroller that mounted plain gets a container', async () => {
  resize(400);
  const { rerender } = render(<Sometimes named={false} />);
  await settle();
  rerender(<Sometimes named />);
  await settle();
  expect(getComputedStyle(screen.getByTestId('in')).flexDirection).toBe('row');
});
