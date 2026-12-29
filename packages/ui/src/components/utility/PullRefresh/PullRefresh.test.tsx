import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { PullRefresh, PullRefreshIndicator, type PullRefreshProps } from './index';
import { LABELS, pullTracker, THRESHOLD } from './PullRefresh.fixtures';

type Overrides = Partial<PullRefreshProps>;

/** One set of props, the tracker with them, so a rerender keeps what it does not name. */
function props(overrides: Overrides = {}): PullRefreshProps {
  return {
    refreshing: false,
    onRefresh: vi.fn(),
    labels: LABELS,
    tracker: pullTracker(),
    thresholdPx: THRESHOLD,
    canStart: () => true,
    dataTestId: 'host',
    indicatorTestId: 'chip',
    children: <p>Orders</p>,
    ...overrides,
  };
}

const list = (): HTMLElement => screen.getByText('Orders');
const chip = (): HTMLElement => screen.getByTestId('chip');
const at = (...ys: number[]) => ({ touches: ys.map((clientY) => ({ clientX: 100, clientY })) });
const down = (y = 0): boolean => fireEvent.touchStart(list(), at(y));
/** `false` when the page was held still. */
const drag = (y: number): boolean => fireEvent.touchMove(list(), at(y));
const lift = (): boolean => fireEvent.touchEnd(list(), at());

const PULLED = 30;
const ARMED = THRESHOLD + 5;

// The gesture loads once and stays: from here on every mount has it at once.
// How it arrives is `PullRefresh.load.test.tsx`.
beforeAll(async () => {
  const { unmount } = render(<PullRefresh {...props()} />);
  await screen.findByTestId('chip');
  unmount();
});

describe('PullRefresh', () => {
  const mount = (given = props()) => {
    const view = render(<PullRefresh {...given} />);
    return { given, set: (next: Overrides) => view.rerender(<PullRefresh {...given} {...next} />), unmount: view.unmount };
  };

  it('rests transparent, above its offset, with an empty live region', () => {
    const { unmount } = mount();
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    expect(chip()).not.toHaveAttribute('aria-hidden');
    expect(chip()).toHaveStyle({ position: 'fixed', pointerEvents: 'none', zIndex: '1250' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByTestId('host')).toHaveStyle({ display: 'contents' });
    unmount();
  });

  it('follows the finger, arms, and calls onRefresh on the lift, once', () => {
    const { given, unmount } = mount();
    down();
    expect(drag(PULLED)).toBe(false);
    expect(chip()).toHaveAttribute('data-phase', 'pulling');
    expect(chip()).toHaveAttribute('data-dragging', 'true');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe('30px');
    expect(chip().style.getPropertyValue('--pwa-ptr-progress')).toBe('0.5');
    expect(screen.getByRole('status')).toHaveTextContent(LABELS.pulling);
    drag(ARMED);
    expect(chip()).toHaveAttribute('data-phase', 'armed');
    expect(chip().style.getPropertyValue('--pwa-ptr-opacity')).toBe('1');
    expect(given.onRefresh).not.toHaveBeenCalled();
    lift();
    expect(given.onRefresh).toHaveBeenCalledTimes(1);
    // The host did not set `refreshing`, so the chip goes to rest.
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe('0px');
    unmount();
  });

  it('calls nothing when it is let go short of the threshold, or taken away', () => {
    const { given, unmount } = mount();
    down();
    drag(PULLED);
    lift();
    down();
    drag(ARMED);
    fireEvent.touchCancel(list());
    expect(given.onRefresh).not.toHaveBeenCalled();
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    unmount();
  });

  it('shows the refresh exactly while the host says so, and refuses a second pull', () => {
    const { given, set, unmount } = mount();
    set({ refreshing: true });
    expect(chip()).toHaveAttribute('data-phase', 'refreshing');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe(`${THRESHOLD}px`);
    expect(screen.getByRole('status')).toHaveTextContent(LABELS.refreshing);
    down();
    expect(drag(ARMED)).toBe(true);
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe(`${THRESHOLD}px`);
    set({ refreshing: false });
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe('0px');
    unmount();
  });

  it('drops a pull that a refresh overtakes', () => {
    const { given, set, unmount } = mount();
    down();
    drag(ARMED);
    set({ refreshing: true });
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    unmount();
  });

  it('drops the pull when it is turned off under the finger, and comes back at rest', () => {
    const { given, set, unmount } = mount();
    down();
    drag(ARMED);
    set({ enabled: false });
    expect(screen.queryAllByTestId('chip')).toHaveLength(0);
    expect(document.body.style.overscrollBehaviorY).toBe('');
    lift();
    set({ enabled: true });
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe('0px');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    unmount();
  });

  it('comes back refreshing when the refresh outlived it being off', () => {
    const { set, unmount } = mount(props({ refreshing: true }));
    set({ enabled: false });
    set({ enabled: true });
    expect(chip()).toHaveAttribute('data-phase', 'refreshing');
    expect(chip().style.getPropertyValue('--pwa-ptr-y')).toBe(`${THRESHOLD}px`);
    unmount();
  });

  it('has no gesture without onRefresh', () => {
    const { unmount } = mount(props({ onRefresh: undefined }));
    expect(screen.queryAllByTestId('chip')).toHaveLength(0);
    down();
    expect(drag(ARMED)).toBe(true);
    unmount();
  });

  it('asks canStart with the touched node and the host, and leaves an inner scroller its scroll', () => {
    const canStart = vi.fn(() => false);
    const { given, unmount } = mount(props({ canStart }));
    down();
    expect(canStart).toHaveBeenCalledWith(list(), screen.getByTestId('host'));
    expect(drag(ARMED)).toBe(true);
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    unmount();
  });

  it('lets a second finger pinch', () => {
    const { given, unmount } = mount();
    fireEvent.touchStart(list(), at(0, 50));
    expect(drag(ARMED)).toBe(true);
    down();
    drag(ARMED);
    expect(fireEvent.touchMove(list(), at(ARMED, 300))).toBe(true);
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    unmount();
  });

  it('forgets a pull whose lift was lost', () => {
    const { given, set, unmount } = mount();
    down();
    drag(ARMED);
    set({ canStart: () => false });
    down();
    lift();
    expect(given.onRefresh).not.toHaveBeenCalled();
    unmount();
  });

  it('calls the latest onRefresh, and never listens again for a new one', () => {
    const { given, set, unmount } = mount();
    const listen = vi.spyOn(screen.getByTestId('host'), 'addEventListener');
    const latest = vi.fn();
    down();
    set({ onRefresh: latest, canStart: () => true, tracker: pullTracker() });
    drag(ARMED);
    lift();
    expect(latest).toHaveBeenCalledTimes(1);
    expect(given.onRefresh).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
    unmount();
  });

  it('renders only when the phase changes, not on each move', () => {
    const commits = vi.fn();
    const { unmount } = render(
      <React.Profiler id="pull" onRender={commits}>
        <PullRefresh {...props()} />
      </React.Profiler>,
    );
    down();
    drag(10);
    commits.mockClear();
    for (let y = 11; y < THRESHOLD; y += 1) drag(y);
    expect(commits).not.toHaveBeenCalled();
    unmount();
  });

  it('catches no error of the host', () => {
    // jsdom reports what a listener throws as an `error` event on the window.
    const reported = vi.fn((event: ErrorEvent) => event.preventDefault());
    const watch = new AbortController();
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- aborted below, in this test
    window.addEventListener('error', reported, { signal: watch.signal });
    const { unmount } = mount(
      props({
        onRefresh: () => {
          throw new Error('offline');
        },
      }),
    );
    down();
    drag(ARMED);
    lift();
    watch.abort();
    expect(reported).toHaveBeenCalledTimes(1);
    expect(chip()).toHaveAttribute('data-phase', 'idle');
    unmount();
  });

  it('holds the document overscroll while any of two is mounted, and gives back what it found', () => {
    const { style } = document.body;
    style.overscrollBehaviorY = 'none';
    const first = mount();
    const second = mount();
    expect(document.documentElement.style.overscrollBehaviorY).toBe('contain');
    first.unmount();
    expect(style.overscrollBehaviorY).toBe('contain');
    second.unmount();
    expect(style.overscrollBehaviorY).toBe('none');
    style.overscrollBehaviorY = '';
  });

  it('renders on a server, silent', () => {
    const html = renderToString(<PullRefresh {...props({ refreshing: true })} />);
    expect(html).toContain('Orders');
    expect(html).not.toContain(LABELS.refreshing);
  });
});

describe('PullRefreshIndicator', () => {
  it('stands where it is told, draws its phase and gives its node', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { rerender } = render(<PullRefreshIndicator ref={ref} phase="pulling" status="Pull" offsetTop={12} zIndex={7} dataTestId="chip" />);
    expect(ref.current).toBe(chip());
    expect(chip()).toHaveStyle({ top: '12px', zIndex: '7' });
    const arrow = chip().querySelector('path')?.getAttribute('d');
    rerender(<PullRefreshIndicator ref={ref} phase="refreshing" status="Refreshing" dataTestId="chip" />);
    expect(chip().querySelector('path')?.getAttribute('d')).not.toBe(arrow);
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing');
  });

  it('stops turning and easing when less motion is asked for', () => {
    act(() => {
      render(<PullRefreshIndicator phase="refreshing" status="" />);
    });
    const rules = [...document.querySelectorAll('style')]
      .flatMap((style) => [...(style.sheet?.cssRules ?? [])])
      .map((rule) => rule.cssText)
      .filter((css) => css.includes('prefers-reduced-motion'))
      .join('\n');
    expect(rules).toMatch(/animation:\s*none/);
    expect(rules).toMatch(/transition:\s*none/);
  });
});
