import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';

/** A `ResizeObserver` the test drives: each `resize()` is one observation, at the width the box then has. */
class FakeObserver {
  static live: FakeObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = false;
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeObserver.live.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
  resize(width: number): void {
    for (const target of this.targets) vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
    this.callback([], this as unknown as ResizeObserver);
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

  it('reports nothing where there is no ResizeObserver', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', undefined);
    const onWidthChange = vi.fn();
    render(<Box dataTestId="b" onWidthChange={onWidthChange}>x</Box>);
    expect(screen.getByTestId('b')).toBeInTheDocument();
    expect(onWidthChange).not.toHaveBeenCalled();
  });
});
