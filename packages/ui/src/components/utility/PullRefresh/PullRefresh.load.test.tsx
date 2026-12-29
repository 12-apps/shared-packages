/** How the web's gesture arrives: a chunk of its own, asked for only by a mount that can be pulled. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PullRefreshProps } from './index';
import { LABELS, pullTracker, THRESHOLD } from './PullRefresh.fixtures';

const LIVE = './PullRefresh.live';
const real = (): Promise<object> => vi.importActual<object>(LIVE);

/** Stands in for the chunk; answers how many times it was asked for, and a `PullRefresh` that never had it. */
async function withChunk(load: () => Promise<object>) {
  const asked = vi.fn(load);
  vi.doMock(LIVE, asked);
  const { PullRefresh } = await import('./index');
  return { asked, PullRefresh };
}

const props = (overrides: Partial<PullRefreshProps> = {}): PullRefreshProps => ({
  refreshing: false,
  onRefresh: vi.fn(),
  labels: LABELS,
  tracker: pullTracker(),
  thresholdPx: THRESHOLD,
  canStart: () => true,
  indicatorTestId: 'chip',
  children: <input aria-label="Search" />,
  ...overrides,
});

const field = (): HTMLElement => screen.getByLabelText('Search');
const chips = (): HTMLElement[] => screen.queryAllByTestId('chip');
/** Lets a chunk that was asked for settle, and React with it. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
};

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.doUnmock(LIVE);
});

describe('the gesture of PullRefresh', () => {
  it('arrives beside children that never mount again for it, and pulls', async () => {
    const { PullRefresh } = await withChunk(real);
    const onRefresh = vi.fn();
    render(<PullRefresh {...props({ onRefresh })} />);
    const typed = field();
    expect(chips()).toHaveLength(0);

    await screen.findByTestId('chip');
    expect(field()).toBe(typed);
    const at = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] });
    fireEvent.touchStart(typed, at(0));
    fireEvent.touchMove(typed, at(THRESHOLD + 5));
    fireEvent.touchEnd(typed, { touches: [] });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['it is off', { enabled: false }],
    ['there is nothing to run', { onRefresh: undefined }],
  ])('is not asked for while %s', async (_when, off) => {
    const { asked, PullRefresh } = await withChunk(real);
    const { rerender } = render(<PullRefresh {...props(off)} />);
    await settle();
    expect(asked).not.toHaveBeenCalled();
    rerender(<PullRefresh {...props()} />);
    await screen.findByTestId('chip');
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('is there from the first commit of a later mount', async () => {
    const { PullRefresh } = await withChunk(real);
    const first = render(<PullRefresh {...props()} />);
    await screen.findByTestId('chip');
    first.unmount();
    render(<PullRefresh {...props()} />);
    expect(chips()).toHaveLength(1);
  });

  it('hydrates what the server drew when it is already here, and keeps the children', async () => {
    const { PullRefresh } = await withChunk(real);
    const page = <PullRefresh {...props({ indicatorTestId: 'late' })} />;
    const host = document.createElement('div');
    host.innerHTML = renderToString(page);
    document.body.append(host);
    const drawn = host.querySelector('input');
    expect(drawn).not.toBeNull();
    render(<PullRefresh {...props({ children: null })} />);
    await screen.findByTestId('chip');

    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(host, page, { onRecoverableError }));
    await screen.findByTestId('late');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(host.querySelector('input')).toBe(drawn);
    act(() => root.unmount());
    host.remove();
  });

  it('tells the latest onLoadError when its chunk fails, keeps the page, and asks again when next turned on', async () => {
    const { PullRefresh } = await withChunk(() => Promise.reject(new Error('offline')));
    const stale = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<PullRefresh {...props({ onLoadError: stale })} />);
    const typed = field();
    rerender(<PullRefresh {...props({ onLoadError: latest })} />);
    await settle();
    expect(stale).not.toHaveBeenCalled();
    expect(latest.mock.calls).toEqual([[expect.any(Error)]]);
    expect(field()).toBe(typed);
    expect(chips()).toHaveLength(0);

    vi.doMock(LIVE, real);
    rerender(<PullRefresh {...props({ onLoadError: latest, enabled: false })} />);
    rerender(<PullRefresh {...props({ onLoadError: latest })} />);
    await screen.findByTestId('chip');
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it('tells nobody of a failure once it is unmounted', async () => {
    const { PullRefresh } = await withChunk(() => Promise.reject(new Error('offline')));
    const onLoadError = vi.fn();
    render(<PullRefresh {...props({ onLoadError })} />).unmount();
    await settle();
    expect(onLoadError).not.toHaveBeenCalled();
  });
});
