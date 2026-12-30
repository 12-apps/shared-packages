// @vitest-environment jsdom
import { MediaStage, StageVideo } from '@12-apps/ui/media/MediaStage';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { guardVideo } from '../guard';
import type { MediaFailReason } from '../types';
import { fakeVideo, pendingPlay, rejection } from './fake-video';

/**
 * ONE TABLE OF THE VIDEO'S RULES, asked of both copies: this package's `guardVideo`,
 * for a host with its own element, and the one inside `StageVideo` of `@12-apps/ui`,
 * which `MediaSlot` draws. The library cannot import this package, so a rule changed
 * in one copy alone is red here.
 */
interface Attempt {
  release: () => void;
  /** A new stall window, with the same source still playing. */
  setWindow: (stallMs: number) => void;
}
type Start = (video: HTMLVideoElement, src: string, stallMs: number, onFail: (reason: MediaFailReason) => void) => Attempt;

const byGuard: Start = (video, src, stallMs, onFail) => {
  const stall = vi.fn(() => stallMs);
  const guard = guardVideo(video, src, { stallMs: stall, onFail });
  return { release: guard.release, setWindow: (next) => void stall.mockReturnValue(next) };
};

/** `StageVideo` makes its own element: it is handed the fake one. */
const byStage: Start = (video, src, stallMs, onFail) => {
  const create = document.createElement.bind(document);
  const making = vi
    .spyOn(document, 'createElement')
    .mockImplementation((tag: string, options?: ElementCreationOptions) => (tag === 'video' ? video : create(tag, options)));
  const stage = (ms: number) => (
    <MediaStage>
      <StageVideo src={src} fit="cover" stallSeconds={ms / 1000} onFail={onFail} />
    </MediaStage>
  );
  const { rerender, unmount } = render(stage(stallMs));
  making.mockRestore();
  expect(screen.getByTestId('stage-video')).toBe(video);
  return { release: unmount, setWindow: (next) => rerender(stage(next)) };
};

function setVisibility(state: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
async function settle(): Promise<void> {
  await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  setVisibility('visible');
  vi.useRealTimers();
});

describe.each([
  ['guardVideo', byGuard],
  ['StageVideo of @12-apps/ui', byStage],
])('the rules of a video, in %s', (_name, begin) => {
  function start({ src = 'clip.mp4', stallMs = 5000, play }: { src?: string; stallMs?: number; play?: () => Promise<void> } = {}) {
    const fake = fakeVideo(document.createElement('video'), play);
    const onFail = vi.fn<(reason: MediaFailReason) => void>();
    return { ...fake, onFail, ...begin(fake.video, src, stallMs, onFail) };
  }

  it('plays the source muted, inline and looping', () => {
    const { video, play, onFail } = start();
    expect(video.getAttribute('src')).toBe('clip.mp4');
    expect([video.muted, video.loop, video.controls]).toEqual([true, true, false]);
    expect(video.playsInline || video.hasAttribute('playsinline')).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('reports an error once and releases the element', () => {
    const { video, pause, load, onFail } = start();
    fireEvent.error(video);
    fireEvent.error(video);
    expect(onFail.mock.calls).toEqual([['error']]);
    expect(video.hasAttribute('src')).toBe(false);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reports a stall once when no timeupdate progress arrives for the host window', () => {
    const { video, onFail } = start();
    pass(4999);
    expect(onFail).not.toHaveBeenCalled();
    pass(1);
    expect(onFail.mock.calls).toEqual([['stall']]);
    pass(60_000);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(video.hasAttribute('src')).toBe(false);
  });

  it('counts progress, not events: a timeupdate with the same time is not progress', () => {
    const { tick, onFail } = start();
    for (const second of [1, 2]) {
      pass(4000);
      tick(second);
    }
    pass(4000);
    expect(onFail).not.toHaveBeenCalled();
    tick(2);
    pass(1000);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('keeps a looping video alive: the playhead going back to 0 is progress', () => {
    const { tick, onFail } = start({ stallMs: 3000 });
    for (const second of [1, 2, 0.1, 1.1, 2, 0.1]) {
      pass(2000);
      tick(second);
    }
    expect(onFail).not.toHaveBeenCalled();
  });

  it('a one-frame clip whose timeupdate always reads 0 is alive while it loops (seeked)', () => {
    const { video, onFail } = start({ stallMs: 2000 });
    for (let second = 0; second < 10; second += 1) {
      pass(250);
      video.dispatchEvent(new Event('timeupdate'));
      video.dispatchEvent(new Event('seeked'));
      pass(750);
    }
    expect(onFail).not.toHaveBeenCalled();
    pass(2000);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it.each([
    ['NotAllowedError', [['play-rejected']], null],
    ['NotSupportedError', [['error']], null],
    ['AbortError', [], 'clip.mp4'],
  ])('a play() refused with %s', async (name, heard, src) => {
    const { video, onFail } = start({ play: rejection(name) });
    await settle();
    expect(onFail.mock.calls).toEqual(heard);
    expect(video.getAttribute('src')).toBe(src);
  });

  it('fires once when two signals arrive together: the first one wins', async () => {
    const { video, onFail } = start({ play: rejection('NotAllowedError') });
    fireEvent.error(video);
    await settle();
    expect(onFail.mock.calls).toEqual([['error']]);
  });

  it.each(['AbortError', 'NotSupportedError'])('its release is silent, whatever comes after it (%s)', async (name) => {
    const pending = pendingPlay();
    const { video, pause, load, onFail, release } = start({ play: pending.play });
    release();
    pending.reject(name);
    fireEvent.error(video);
    pass(60_000);
    await settle();
    expect(onFail).not.toHaveBeenCalled();
    expect(video.hasAttribute('src')).toBe(false);
    expect([pause.mock.calls.length, load.mock.calls.length]).toEqual([1, 1]);
  });

  it('an error event with video.error null (a failed poster on Chromium 90) is not a failure', () => {
    const { video, setError, onFail, pause } = start();
    setError(null);
    fireEvent.error(video);
    expect(onFail).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
    expect(video.getAttribute('src')).toBe('clip.mp4');
  });

  it('an empty src fails at once with error and plays nothing', () => {
    const { play, onFail } = start({ src: '' });
    expect(onFail.mock.calls).toEqual([['error']]);
    expect(play).not.toHaveBeenCalled();
  });

  it('counts no hidden time, starts a paused video again once visible, and gives it a full window', () => {
    const { play, onFail } = start();
    pass(3000);
    setVisibility('hidden');
    pass(600_000);
    expect(onFail).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(play).toHaveBeenCalledTimes(2);
    pass(4999);
    expect(onFail).not.toHaveBeenCalled();
    pass(1);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('leaves a video that kept playing alone when the page is visible again', () => {
    const { video, play } = start();
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    setVisibility('hidden');
    setVisibility('visible');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('a page that starts hidden counts nothing until it is visible', () => {
    setVisibility('hidden');
    const { onFail } = start();
    pass(60_000);
    expect(onFail).not.toHaveBeenCalled();
    setVisibility('visible');
    pass(5000);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('starts nothing again once released', () => {
    const { play, release } = start();
    release();
    setVisibility('hidden');
    setVisibility('visible');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])('a window of %s turns the stall signal off and never drops the clip', (stallMs) => {
    const { onFail } = start({ stallMs });
    pass(10 * 60_000);
    expect(onFail).not.toHaveBeenCalled();
  });

  it.each([
    ['holds a window under one second to one second', 10, 999, 1],
    ['caps a huge window at the longest timer, instead of firing at once', 1e12, 2_147_483_646, 1],
  ])('%s', (_rule, stallMs, quiet, rest) => {
    const { onFail } = start({ stallMs });
    pass(quiet);
    expect(onFail).not.toHaveBeenCalled();
    pass(rest);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('reads the window each time the timer is armed, and does not restart the video for it', () => {
    const { play, tick, onFail, setWindow } = start();
    setWindow(2000);
    tick(1);
    pass(1999);
    expect(onFail).not.toHaveBeenCalled();
    pass(1);
    expect(onFail.mock.calls).toEqual([['stall']]);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
