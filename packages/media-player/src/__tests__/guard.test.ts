// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { guardVideo } from '../guard';
import type { MediaFailReason } from '../types';
import { fakeVideo } from './fake-video';

/** What only a host of `guardVideo` sees. The rules it shares with the slot are in `video-rules.test.tsx`. */
function setup() {
  const fake = fakeVideo(document.createElement('video'));
  const onFail = vi.fn<(reason: MediaFailReason) => void>();
  return { ...fake, onFail };
}

describe('guardVideo for a host with its own element', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('takes the window as a number too', () => {
    const { video, onFail } = setup();
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    vi.advanceTimersByTime(4999);
    expect(onFail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('release after a failure and a second release do nothing more', () => {
    const { video, pause, onFail } = setup();
    const guard = guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail });
    fireEvent.error(video);
    guard.release();
    guard.release();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a second guard on the same element has its own verdict', () => {
    const { video, onFail } = setup();
    const first = guardVideo(video, 'a.mp4', { stallMs: 5000, onFail });
    fireEvent.error(video);
    first.release();
    guardVideo(video, 'b.mp4', { stallMs: 5000, onFail });
    fireEvent.error(video);
    expect(onFail).toHaveBeenCalledTimes(2);
    expect(video.getAttribute('src')).toBeNull();
  });

  it('release leaves no timer and no listener behind', () => {
    const { video, onFail } = setup();
    const onVideo = vi.spyOn(video, 'removeEventListener');
    const onDocument = vi.spyOn(document, 'removeEventListener');
    guardVideo(video, 'clip.mp4', { stallMs: 5000, onFail }).release();
    expect(vi.getTimerCount()).toBe(0);
    expect(onVideo.mock.calls.map((call) => call[0]).sort()).toEqual(['error', 'seeked', 'timeupdate']);
    expect(onDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    onDocument.mockRestore();
  });
});
