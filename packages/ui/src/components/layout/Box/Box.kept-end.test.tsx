/* eslint-disable test-flakiness/no-viewport-dependent -- jsdom lays nothing out: every height and scrollTop here is supplied by the test */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';

/**
 * `scroll="end"` on the web (FUT-7072). jsdom lays nothing out, so the box's
 * heights and its `scrollTop` are supplied, and the ResizeObserver is stubbed.
 */
const observers: { notify: ResizeObserverCallback; seen: Set<Element> }[] = [];

class SizeObserver {
  private readonly own: (typeof observers)[number];
  constructor(notify: ResizeObserverCallback) {
    this.own = { notify, seen: new Set() };
    observers.push(this.own);
  }
  observe(element: Element): void {
    this.own.seen.add(element);
  }
  unobserve(): void {}
  disconnect(): void {
    this.own.seen.clear();
  }
}

const resized = () =>
  act(() => {
    for (const { notify, seen } of observers) if (seen.size > 0) notify([], {} as ResizeObserver);
  });

const isWatched = (element: Element) => observers.some(({ seen }) => seen.has(element));

/** Gives `element` a layout: its own height, its content's, and a `scrollTop` that holds what is written. */
function layOut(element: HTMLElement, content: number, height = 200): void {
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: content });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: height });
  if (!Object.getOwnPropertyDescriptor(element, 'scrollTop')) {
    Object.defineProperty(element, 'scrollTop', { configurable: true, writable: true, value: 0 });
  }
  resized();
}

beforeAll(() => vi.stubGlobal('ResizeObserver', SizeObserver));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  observers.length = 0;
});

describe('Box scroll="end" (web)', () => {
  it('scrolls itself to the end, without a smooth scroll', () => {
    render(<Box scroll="end" dataTestId="end" />);
    const box = screen.getByTestId('end');
    layOut(box, 500);
    expect(box.scrollTop).toBe(500);
    expect(box).toHaveStyle({ overflowY: 'auto', scrollBehavior: 'auto' });
    expect(box).not.toHaveAttribute('scroll');
  });

  it('stays at the end after its content grows and after it shrinks', () => {
    render(<Box scroll="end" dataTestId="end" />);
    const box = screen.getByTestId('end');
    layOut(box, 500);
    layOut(box, 900);
    expect(box.scrollTop).toBe(900);
    layOut(box, 300);
    expect(box.scrollTop).toBe(300);
  });

  it('follows the box when it shrinks, as with a keyboard opening', () => {
    render(<Box scroll="end" dataTestId="end" />);
    const box = screen.getByTestId('end');
    layOut(box, 500, 400);
    box.scrollTop = 0;
    layOut(box, 500, 150);
    expect(box.scrollTop).toBe(500);
  });

  it('follows a child added later, and watches its size', async () => {
    const { rerender } = render(<Box scroll="end" dataTestId="end" />);
    const box = screen.getByTestId('end');
    layOut(box, 200);
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 640 });
    rerender(
      <Box scroll="end" dataTestId="end">
        <div data-testid="alert">no</div>
      </Box>,
    );
    await waitFor(() => expect(box.scrollTop).toBe(640));
    expect(isWatched(screen.getByTestId('alert'))).toBe(true);
  });

  it('leaves the person where they scrolled when no height changes', async () => {
    render(<Box scroll="end" dataTestId="end"><span data-testid="child">a</span></Box>);
    const box = screen.getByTestId('end');
    layOut(box, 500);
    box.scrollTop = 40;
    await act(async () => screen.getByTestId('child').setAttribute('class', 'pressed'));
    resized();
    expect(box.scrollTop).toBe(40);
  });

  it('leaves a plain scrolling box at the top', () => {
    render(<Box scroll dataTestId="plain" />);
    const box = screen.getByTestId('plain');
    layOut(box, 500);
    expect(box.scrollTop).toBe(0);
  });

  it('keeps the caller ref, and fires a press on a button inside once', () => {
    const ref = React.createRef<HTMLDivElement>();
    const press = vi.fn();
    render(
      <Box scroll="end" ref={ref} dataTestId="end">
        <button type="button" onClick={press}>Entrar</button>
      </Box>,
    );
    expect(ref.current).toBe(screen.getByTestId('end'));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(press).toHaveBeenCalledTimes(1);
  });
});
