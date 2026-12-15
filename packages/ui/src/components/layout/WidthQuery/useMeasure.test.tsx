import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useMeasure } from './useMeasure';

interface Entry {
  contentRect: { width: number; height: number };
  borderBoxSize?: Array<{ inlineSize: number; blockSize: number }>;
}

type Notify = (entries?: Entry[]) => void;

/** One stub `ResizeObserver` per test: the callback, and what it was asked to watch. */
const observers: Array<{ notify: Notify; observed: Element[]; disconnect: ReturnType<typeof vi.fn> }> = [];

class StubObserver {
  readonly record: (typeof observers)[number];
  constructor(notify: Notify) {
    this.record = { notify, observed: [], disconnect: vi.fn() };
    observers.push(this.record);
  }
  observe(element: Element): void {
    this.record.observed.push(element);
  }
  unobserve(): void {}
  disconnect(): void {
    this.record.disconnect();
  }
}

const rect = (width: number, height: number) => ({ width, height }) as DOMRect;

/** Renders a measured box and writes what the hook returns, and how many renders it took. */
function Probe({ show = true, renders }: { show?: boolean; renders?: { count: number } }) {
  const { ref, width, height } = useMeasure<HTMLDivElement>();
  if (renders) renders.count += 1;
  return (
    <>
      {show ? <div ref={ref} data-testid="box" /> : null}
      <span data-testid="size">{`${String(width)}x${String(height)}`}</span>
    </>
  );
}

describe('useMeasure (web)', () => {
  beforeEach(() => {
    observers.length = 0;
    vi.stubGlobal('ResizeObserver', StubObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reads the size before paint, then follows a resize', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(480, 120));
    render(<Probe />);
    expect(screen.getByTestId('size')).toHaveTextContent('480x120');
    expect(observers).toHaveLength(1);
    expect(observers[0]?.observed).toEqual([screen.getByTestId('box')]);
    act(() => observers[0]?.notify([{ contentRect: { width: 390, height: 200 } }]));
    expect(screen.getByTestId('size')).toHaveTextContent('390x200');
  });

  it('reads the border box, padding and border included, where the browser reports one', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(240, 90));
    render(<Probe />);
    expect(screen.getByTestId('size')).toHaveTextContent('240x90');
    act(() =>
      observers[0]?.notify([{ contentRect: { width: 174, height: 24 }, borderBoxSize: [{ inlineSize: 208, blockSize: 58 }] }]),
    );
    expect(screen.getByTestId('size')).toHaveTextContent('208x58');
  });

  it('reads the element again when the observer reports no entry', () => {
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(480, 120));
    render(<Probe />);
    spy.mockReturnValue(rect(300, 90));
    act(() => observers[0]?.notify());
    expect(screen.getByTestId('size')).toHaveTextContent('300x90');
  });

  it('stops observing on unmount', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(480, 120));
    const { unmount } = render(<Probe />);
    unmount();
    expect(observers[0]?.disconnect).toHaveBeenCalledTimes(1);
  });

  it('is null until the element mounts, measures it then, and lets it go when it leaves', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(640, 80));
    const { rerender } = render(<Probe show={false} />);
    expect(screen.getByTestId('size')).toHaveTextContent('nullxnull');
    expect(observers).toHaveLength(0);
    rerender(<Probe show />);
    expect(screen.getByTestId('size')).toHaveTextContent('640x80');
    rerender(<Probe show={false} />);
    expect(observers[0]?.disconnect).toHaveBeenCalledTimes(1);
  });

  it('renders nothing for a resize that changes no size', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(480, 120));
    const renders = { count: 0 };
    render(<Probe renders={renders} />);
    const settled = renders.count;
    act(() => observers[0]?.notify([{ contentRect: { width: 480, height: 120 } }]));
    expect(renders.count).toBe(settled);
  });

  it('keeps the first size where there is no ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(300, 60));
    const { unmount } = render(<Probe />);
    expect(screen.getByTestId('size')).toHaveTextContent('300x60');
    expect(() => unmount()).not.toThrow();
  });
});
