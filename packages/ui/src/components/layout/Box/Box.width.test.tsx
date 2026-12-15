import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';

/**
 * A `ResizeObserver` the test drives: each `resize()` is one observation,
 * carrying the border box the box is then laid out at. `getBoundingClientRect`
 * is set to a different, transformed width, so a hook that reads it reports
 * the wrong number.
 */
class FakeObserver {
  static live: FakeObserver[] = [];
  readonly targets: Element[] = [];
  readonly options: (ResizeObserverOptions | undefined)[] = [];
  disconnected = false;
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeObserver.live.push(this);
  }
  observe(target: Element, options?: ResizeObserverOptions): void {
    this.targets.push(target);
    this.options.push(options);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
  resize(width: number): void {
    const entries = this.targets.map((target) => {
      vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ width: width * 0.75 } as DOMRect);
      return { target, borderBoxSize: [{ inlineSize: width, blockSize: 0 }] } as unknown as ResizeObserverEntry;
    });
    this.callback(entries, this as unknown as ResizeObserver);
  }
  /** An observation from a browser with no `borderBoxSize`: the box's `offsetWidth` stands in. */
  resizeWithoutBorderBox(width: number): void {
    const entries = this.targets.map((target) => {
      Object.defineProperty(target, 'offsetWidth', { configurable: true, value: width });
      return { target } as unknown as ResizeObserverEntry;
    });
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

beforeEach(() => {
  FakeObserver.live = [];
  vi.stubGlobal('ResizeObserver', FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Box onWidthChange (web)', () => {
  it('reports the border-box width once known and on each change, never the same width twice', () => {
    const onWidthChange = vi.fn();
    render(<Box dataTestId="b" px={2} onWidthChange={onWidthChange}>x</Box>);
    const [observer] = FakeObserver.live;
    expect(observer?.targets).toEqual([screen.getByTestId('b')]);
    expect(observer?.options).toEqual([{ box: 'border-box' }]);
    observer!.resize(480);
    observer!.resize(480);
    observer!.resize(390);
    expect(onWidthChange.mock.calls).toEqual([[480], [390]]);
  });

  it('calls the latest callback without observing again', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Box onWidthChange={first}>x</Box>);
    rerender(<Box onWidthChange={second}>x</Box>);
    expect(FakeObserver.live).toHaveLength(1);
    FakeObserver.live[0]!.resize(600);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(600);
  });

  it('stops observing when the box goes', () => {
    const { unmount } = render(<Box onWidthChange={vi.fn()}>x</Box>);
    expect(FakeObserver.live[0]!.disconnected).toBe(false);
    unmount();
    expect(FakeObserver.live[0]!.disconnected).toBe(true);
  });

  it('observes nothing for a box that does not ask, and keeps the prop off the element', () => {
    render(<Box dataTestId="plain">x</Box>);
    expect(FakeObserver.live).toHaveLength(0);
    render(<Box dataTestId="asks" onWidthChange={vi.fn()}>x</Box>);
    expect(screen.getByTestId('asks')).not.toHaveAttribute('onwidthchange');
    expect(screen.getByTestId('plain')).toBeInTheDocument();
  });

  it("still hands the element to the caller's ref", () => {
    const ref = React.createRef<HTMLDivElement>();
    const seen: (HTMLDivElement | null)[] = [];
    render(
      <>
        <Box ref={ref} dataTestId="obj" onWidthChange={vi.fn()}>x</Box>
        <Box ref={(node) => { seen.push(node); }} dataTestId="fn">y</Box>
      </>,
    );
    expect(ref.current).toBe(screen.getByTestId('obj'));
    expect(seen[0]).toBe(screen.getByTestId('fn'));
  });

  it('reports the laid-out width, not one an ancestor transform shrank', () => {
    // A 320px box inside a `scale(0.75)` entry transition: the client rect is
    // 240, the border box 320, and no observation comes when the scale ends.
    const onWidthChange = vi.fn();
    render(<Box onWidthChange={onWidthChange}>x</Box>);
    FakeObserver.live[0]!.resize(320);
    expect(onWidthChange.mock.calls).toEqual([[320]]);
  });

  it('falls back to offsetWidth where an observation has no border box', () => {
    const onWidthChange = vi.fn();
    render(<Box onWidthChange={onWidthChange}>x</Box>);
    FakeObserver.live[0]!.resizeWithoutBorderBox(300);
    expect(onWidthChange.mock.calls).toEqual([[300]]);
  });

  it('reports nothing where there is no ResizeObserver', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', undefined);
    const onWidthChange = vi.fn();
    render(<Box dataTestId="b" onWidthChange={onWidthChange}>x</Box>);
    expect(screen.getByTestId('b')).toBeInTheDocument();
    expect(onWidthChange).not.toHaveBeenCalled();
  });
});

/**
 * A Box forwards its ref as MUI's did before `onWidthChange`: React 19 runs a
 * callback ref's returned cleanup on detach instead of calling it with `null`,
 * and a ref with no cleanup, or an object ref, is cleared. Asked for a width
 * or not, the caller sees the same calls.
 */
describe.each([
  ['without onWidthChange', undefined],
  ['with onWidthChange', vi.fn()],
])('Box ref forwarding (web, %s)', (_name, onWidthChange) => {
  it("runs a callback ref's cleanup on unmount and never calls it with null", () => {
    const calls: string[] = [];
    const cleanup = vi.fn();
    const ref = (node: HTMLDivElement | null): (() => void) => {
      calls.push(node === null ? 'null' : node.tagName);
      return cleanup;
    };
    const { unmount } = render(<Box ref={ref} onWidthChange={onWidthChange}>x</Box>);
    unmount();
    expect(calls).toEqual(['DIV']);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('calls a callback ref with no cleanup with the node, then null', () => {
    const seen: (HTMLDivElement | null)[] = [];
    const { unmount } = render(
      <Box ref={(node) => { seen.push(node); }} dataTestId="fn" onWidthChange={onWidthChange}>x</Box>,
    );
    const node = screen.getByTestId('fn');
    unmount();
    expect(seen).toEqual([node, null]);
  });

  it('sets an object ref to the node, and clears it on unmount', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { unmount } = render(<Box ref={ref} dataTestId="obj" onWidthChange={onWidthChange}>x</Box>);
    expect(ref.current).toBe(screen.getByTestId('obj'));
    unmount();
    expect(ref.current).toBeNull();
  });
});
