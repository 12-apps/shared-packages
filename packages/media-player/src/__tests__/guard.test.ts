// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { guardVideo } from '../guard';
import type { MediaFailReason } from '../types';
import { fakeVideo, rejection } from './fake-video';

function setup(playResult?: () => Promise<void>) {
  const fake = fakeVideo(document.createElement('video'), playResult);
  const onFail = vi.fn<(reason: MediaFailReason) => void>();
  return { ...fake, onFail };
}

describe('guardVideo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays the source muted, inline and looping', () => {
    const { video, play, onFail } = setup();
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    expect(video.getAttribute('src')).toBe('clip.mp4');
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.controls).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('reports an error once and releases the element', () => {
    const { video, pause, load, onFail } = setup();
    guardVideo(video, 'broken.mp4', { stallMs: 5000, onFail });
    video.dispatchEvent(new Event('error'));
    video.dispatchEvent(new Event('error'));
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
    expect(video.hasAttribute('src')).toBe(false);
    expect(pause).toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
  });

  it('reports a stall once when no timeupdate progress arrives for the host window', () => {
    const { video, onFail } = setup();
    guardVideo(video, 'slow.mp4', { stallMs: 5000, onFail });
    vi.advanceTimersByTime(4999);
    expect(onFail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('stall');
    vi.advanceTimersByTime(60_000);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(video.hasAttribute('src')).toBe(false);
  });

  it('counts progress, not events: a timeupdate with the same time is not progress', () => {
    const { video, tick, onFail } = setup();
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    vi.advanceTimersByTime(4000);
    tick(1);
    vi.advanceTimersByTime(4000);
    tick(2);
    vi.advanceTimersByTime(4000);
    expect(onFail).not.toHaveBeenCalled();
    tick(2);
    vi.advanceTimersByTime(4000);
    tick(2);
    vi.advanceTimersByTime(1000);
    expect(onFail).toHaveBeenCalledWith('stall');
  });

  it('keeps a looping video alive: the playhead going back to 0 is progress', () => {
    const { video, tick, onFail } = setup();
    guardVideo(video, 'short.mp4', { stallMs: 3000, onFail });
    for (const second of [1, 2, 0.1, 1.1, 2, 0.1]) {
      vi.advanceTimersByTime(2000);
      tick(second);
    }
    expect(onFail).not.toHaveBeenCalled();
  });

  it('reports a rejected play() once', async () => {
    const { video, onFail } = setup(rejection('NotAllowedError'));
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    await vi.advanceTimersByTimeAsync(0);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('play-rejected');
    expect(video.hasAttribute('src')).toBe(false);
  });

  it('does not count an AbortError as a failure', async () => {
    const { video, onFail } = setup(rejection('AbortError'));
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    await vi.advanceTimersByTimeAsync(0);
    expect(onFail).not.toHaveBeenCalled();
    expect(video.getAttribute('src')).toBe('clip.mp4');
  });

  it('fires once when two signals arrive together: the first one wins', async () => {
    const { video, onFail } = setup(rejection('NotAllowedError'));
    guardVideo(video, 'clip.mp4', { stallMs: 0, onFail });
    video.dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(10);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
  });

  it('release stops the video, clears the source and never calls onFail', async () => {
    let rejectPlay: (reason: unknown) => void = () => undefined;
    const { video, pause, load, onFail } = setup(
      () => new Promise<void>((_, reject) => { rejectPlay = reject; }),
    );
    const guard = guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    guard.release();
    // The pending play() rejects the way a browser rejects one the release interrupted.
    rejectPlay(Object.assign(new Error('interrupted'), { name: 'AbortError' }));
    video.dispatchEvent(new Event('error'));
    vi.advanceTimersByTime(60_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(onFail).not.toHaveBeenCalled();
    expect(video.hasAttribute('src')).toBe(false);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('ignores any pending rejection after release, whatever its name', async () => {
    let rejectPlay: (reason: unknown) => void = () => undefined;
    const { video, onFail } = setup(() => new Promise<void>((_, reject) => { rejectPlay = reject; }));
    const guard = guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    guard.release();
    rejectPlay(Object.assign(new Error('late'), { name: 'NotSupportedError' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('release after a failure and a second release do nothing more', () => {
    const { video, pause, onFail } = setup();
    const guard = guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    video.dispatchEvent(new Event('error'));
    guard.release();
    guard.release();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a second guard on the same element has its own verdict', () => {
    const { video, onFail } = setup();
    const first = guardVideo(video, 'a.mp4', { stallMs: 5000, onFail });
    video.dispatchEvent(new Event('error'));
    first.release();
    guardVideo(video, 'b.mp4', { stallMs: 5000, onFail });
    video.dispatchEvent(new Event('error'));
    expect(onFail).toHaveBeenCalledTimes(2);
    expect(video.getAttribute('src')).toBeNull();
  });
});
