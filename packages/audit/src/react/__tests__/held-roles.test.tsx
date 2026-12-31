// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeldLinesContext, useHeldRole, useHeldRoles } from '../held-roles';

/** What the browser's own layout would say, which jsdom does not have. */
const widths = new Map<'frame' | 'table', number>();
/** Sets the box's width, the table's, or both. */
function layOut(next: { frame?: number; table?: number }): void {
  if (next.frame !== undefined) widths.set('frame', next.frame);
  if (next.table !== undefined) widths.set('table', next.table);
}

const observed = new Map<Element, () => void>();

class ManualResizeObserver implements ResizeObserver {
  readonly #tell: () => void;
  constructor(callback: ResizeObserverCallback) {
    this.#tell = () => callback([], this);
  }
  observe(element: Element): void {
    observed.set(element, this.#tell);
  }
  unobserve(element: Element): void {
    observed.delete(element);
  }
  disconnect(): void {
    observed.clear();
  }
}

const nextFrame = (): void => act(() => void vi.advanceTimersToNextFrame());

/** `element` changed size, and the browser drew the next frame. */
function resize(element: Element): void {
  observed.get(element)?.();
  nextFrame();
}

function Line({ name, display = 'inline-block' }: { name: string; display?: string }): JSX.Element {
  const { released, lineRef } = useHeldRole();
  return (
    <p ref={lineRef} data-testid={name}>
      {released ? 'free' : 'held'}
      <span style={{ display }} />
    </p>
  );
}

type Lines = ReturnType<typeof useHeldRoles>['lines'];

function Frame({ children, tellLines }: { children: ReactNode; tellLines?: (lines: Lines) => void }): JSX.Element {
  const { lines, frameRef } = useHeldRoles();
  tellLines?.(lines);
  return (
    <HeldLinesContext.Provider value={lines}>
      <div ref={frameRef} data-testid="frame">{children}</div>
    </HeldLinesContext.Provider>
  );
}

const table = (...lines: ReactNode[]): JSX.Element => (
  <table><tbody><tr><td>{lines}</td></tr></tbody></table>
);

describe('the frame that measures a table and lets its held lines go', () => {
  beforeEach(() => {
    layOut({ frame: 100, table: 100 });
    vi.stubGlobal('ResizeObserver', ManualResizeObserver);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: widths.get(this.tagName === 'TABLE' ? 'table' : 'frame') } as DOMRect;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    observed.clear();
  });

  it('lets go only of a piece that is held in a box of its own now', () => {
    layOut({ table: 120 });
    render(<Frame>{table(<Line key="a" name="boxed" />, <Line key="b" name="wrapping" display="inline" />)}</Frame>);
    nextFrame();
    expect(screen.getByTestId('boxed').textContent).toBe('free');
    expect(screen.getByTestId('wrapping').textContent).toBe('held');
  });

  it('takes a table wider by a rounding of half a pixel as one that fits', () => {
    layOut({ table: 100.4 });
    render(<Frame>{table(<Line key="a" name="line" />)}</Frame>);
    nextFrame();
    expect(screen.getByTestId('line').textContent).toBe('held');
    layOut({ table: 100.6 });
    resize(screen.getByRole('table'));
    expect(screen.getByTestId('line').textContent).toBe('free');
  });

  it('measures again when the box alone changes size', () => {
    render(<Frame>{table(<Line key="a" name="line" />)}</Frame>);
    nextFrame();
    layOut({ frame: 80 });
    resize(screen.getByTestId('frame'));
    expect(screen.getByTestId('line').textContent).toBe('free');
  });

  it('measures a table that mounts after its box', async () => {
    layOut({ table: 120 });
    const { rerender } = render(<Frame>loading</Frame>);
    nextFrame();
    rerender(<Frame>{table(<Line key="a" name="line" />)}</Frame>);
    // The box is told of its new content once the script that drew it ends.
    await act(() => Promise.resolve());
    nextFrame();
    expect(screen.getByTestId('line').textContent).toBe('free');
    expect(observed.has(screen.getByRole('table'))).toBe(true);
  });

  it('stops watching when it leaves the page', () => {
    const { unmount } = render(<Frame>{table(<Line key="a" name="line" />)}</Frame>);
    nextFrame();
    expect(observed.size).toBe(2);
    // A size told just before leaving: the frame it asks for must not run after.
    observed.get(screen.getByRole('table'))?.();
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(observed.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('forgets a line that left the table', () => {
    const tellLines = vi.fn<(lines: Lines) => void>();
    const { rerender } = render(<Frame tellLines={tellLines}>{table(<Line key="a" name="a" />, <Line key="b" name="b" />)}</Frame>);
    rerender(<Frame>{table(<Line key="a" name="a" />)}</Frame>);
    expect(tellLines.mock.lastCall?.[0].size).toBe(1);
  });
});
