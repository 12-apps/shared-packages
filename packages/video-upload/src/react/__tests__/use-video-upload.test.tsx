/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation --
   `net` and `h` are the locals of each test (the fake network and the rendered hook), created in
   `setup()` per test; the rule reads the names as shared state. */
// @vitest-environment jsdom
import { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBoundVideoUpload, type UseVideoUploadOptions, type VideoAsset } from '../use-video-upload';
import { FakeXhr, KEY_A, KEY_B, MB, bigFile, binding, failed, fakeFetch, messages, mp4File, processing, ready, textFile } from './harness';

/** Let the microtasks (a file read, a fetch answer) settle inside `act`. */
// jsdom's FileReader finishes on the real event loop, which fake timers do not move: wait it out first.
const realTurn = () => new Promise<void>((resolve) => setImmediate(resolve));
const settle = async () => {
  await act(async () => {
    await realTurn();
    await realTurn();
    await vi.advanceTimersByTimeAsync(0);
  });
};
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** `answers` are queued BEFORE the render: a poll starts the moment a conversion is on screen. */
function setup(options: Omit<UseVideoUploadOptions, 'subject'> = {}, strict = false, answers: (net: ReturnType<typeof fakeFetch>) => void = () => {}) {
  const net = fakeFetch();
  answers(net);
  const wrapper = strict ? ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode> : undefined;
  const view = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', ...options }), { wrapper });
  return { net, ...view };
}

async function pickAndAccept(h: ReturnType<typeof setup>, key = KEY_A) {
  act(() => h.result.current.pick(mp4File()));
  await settle();
  act(() => FakeXhr.last().respond(202, processing(key)));
  await settle();
}

describe('useVideoUpload', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses a 60 MB file before any request, with the too-large sentence', async () => {
    const h = setup();
    const file = bigFile(60 * MB);
    const read = vi.spyOn(file, 'slice');
    act(() => h.result.current.pick(file));
    await settle();
    expect(read).not.toHaveBeenCalled();
    expect(FakeXhr.all).toHaveLength(0);
    expect(h.net.calls).toHaveLength(0);
    expect(h.result.current.phase).toBe('failed');
    expect(h.result.current.failure).toMatchObject({ kind: 'too_large', message: messages.too_large, retryable: false });
  });

  it('judges the bytes, not the declared type: a text file called video/mp4 is not a video, a typeless mp4 goes up', async () => {
    const h = setup();
    act(() => h.result.current.pick(textFile()));
    await settle();
    expect(h.result.current.failure?.kind).toBe('not_a_video');
    expect(FakeXhr.all).toHaveLength(0);

    act(() => h.result.current.pick(mp4File('clip', '')));
    await settle();
    expect(FakeXhr.last().headers['content-type']).toBe('video/mp4');
    expect(h.result.current.phase).toBe('sending');
  });

  it('shows the progress as a fraction that never passes 1', async () => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => FakeXhr.last().progress(50, 100));
    expect(h.result.current.progress).toBe(0.5);
    act(() => FakeXhr.last().progress(130, 100));
    expect(h.result.current.progress).toBe(1);
    act(() => FakeXhr.last().progress(10, 0));
    expect(h.result.current.progress).toBeNull();
  });

  it('shows a lost connection mid-upload as offline with a retry that sends the same file again', async () => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => FakeXhr.last().fail());
    await settle();
    expect(h.result.current.phase).toBe('offline');
    expect(h.result.current.failure).toMatchObject({ kind: 'network_lost', retryable: true });

    act(() => h.result.current.retry());
    await settle();
    expect(FakeXhr.all).toHaveLength(2);
    expect(h.result.current.phase).toBe('sending');
  });

  it('tells the offline browser from a lost connection', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => FakeXhr.last().fail());
    await settle();
    expect(h.result.current.failure?.kind).toBe('offline');
    online.mockRestore();
  });

  it.each([
    [415, 'not_a_video'],
    [413, 'too_large'],
    [422, 'too_long'],
    [409, 'too_many_videos'],
  ] as const)('says the server refusal %i in its own sentence (%s)', async (status, problem) => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => FakeXhr.last().respond(status, { error: 'x', problem }));
    await settle();
    expect(h.result.current.failure).toMatchObject({ kind: problem, message: messages[problem], retryable: false });
  });

  it('reads a 401 as an ended session that a retry can fix, and an unknown error as unavailable', async () => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => FakeXhr.last().respond(401, { error: 'Unauthorized' }));
    await settle();
    expect(h.result.current.failure).toMatchObject({ kind: 'session_expired', retryable: true });

    act(() => h.result.current.retry());
    await settle();
    act(() => FakeXhr.last().respond(500, 'oops'));
    await settle();
    expect(h.result.current.failure).toMatchObject({ kind: 'unavailable', retryable: true });
  });

  it('follows the conversion with a growing wait until it is ready, and tells the host each step', async () => {
    const onChange = vi.fn();
    const h = setup({ onChange }, false, (net) => {
      net.answer(200, processing(KEY_A));
      net.answer(200, processing(KEY_A));
      net.answer(200, ready(KEY_A));
    });
    await pickAndAccept(h);
    expect(onChange).toHaveBeenLastCalledWith({ videoKey: KEY_A, status: 'processing' });
    expect(h.result.current.phase).toBe('converting');
    expect(h.net.calls).toHaveLength(1);

    await tick(999);
    expect(h.net.calls).toHaveLength(1);
    await tick(1);
    expect(h.net.calls).toHaveLength(2);

    await tick(1499);
    expect(h.net.calls).toHaveLength(2);
    await tick(1);
    expect(h.net.calls).toHaveLength(3);

    await tick(10_000);
    expect(h.result.current.phase).toBe('ready');
    expect(h.result.current.asset).toEqual({ videoKey: KEY_A, status: 'ready', durationSeconds: 20 });
    expect(onChange).toHaveBeenLastCalledWith({ videoKey: KEY_A, status: 'ready', durationSeconds: 20 });
    expect(h.net.calls).toHaveLength(3);
  });

  it('shows the failed status in its own sentence, the cause first, and an unknown cause as the reason', async () => {
    const h = setup({}, false, (net) => net.answer(200, failed(KEY_A, 'conversion_failed', 'resolution_too_high')));
    await pickAndAccept(h);
    expect(h.result.current.phase).toBe('failed');
    expect(h.result.current.failure?.message).toBe(messages.resolution_too_high);

    const g = setup({ initialAsset: { videoKey: KEY_B, status: 'failed', reason: 'conversion_failed', cause: 'from_the_future' } });
    expect(g.result.current.failure?.message).toBe(messages.conversion_failed);
    const n = setup({}, false, (net) => net.answer(200, failed(KEY_A, 'conversion_failed', 'from_the_future')));
    await pickAndAccept(n);
    expect(n.result.current.phase).toBe('failed');
    expect(n.result.current.failure?.message).toBe(messages.conversion_failed);
  });

  it('stops polling and aborts the request on unmount, and nothing after it changes', async () => {
    const h = setup();
    await pickAndAccept(h);
    const signal = h.net.calls[0]?.signal;
    h.unmount();
    expect(signal?.aborted).toBe(true);
    const before = h.net.calls.length;
    await tick(60_000);
    expect(h.net.calls).toHaveLength(before);
  });

  it('aborts a send on unmount', async () => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    h.unmount();
    expect(FakeXhr.last().aborted).toBe(true);
  });

  it('ignores a status answer that arrives after the video was removed', async () => {
    const onChange = vi.fn();
    let answerLate!: (status: number, body: unknown) => void;
    const h = setup({ onChange }, false, (net) => {
      answerLate = net.defer();
    });
    await pickAndAccept(h);
    act(() => h.result.current.remove());
    expect(h.result.current.phase).toBe('empty');
    expect(onChange).toHaveBeenLastCalledWith(null);
    answerLate(200, ready(KEY_A));
    await settle();
    await tick(20_000);
    expect(h.result.current.phase).toBe('empty');
    expect(h.result.current.asset).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('picks up a conversion that is running when the screen reopens, and does not resend', async () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'processing' } }, false, (net) => net.answer(200, ready(KEY_A)));
    expect(h.result.current.phase).toBe('converting');
    await settle();
    expect(h.net.calls[0]?.url).toContain('/api/uploads/video/');
    expect(h.result.current.phase).toBe('ready');
    expect(FakeXhr.all).toHaveLength(0);
  });

  it('shows a ready asset from the host with no request at all', () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'ready', durationSeconds: 20 } });
    expect(h.result.current.phase).toBe('ready');
    expect(h.net.calls).toHaveLength(0);
  });

  it('reads initialAsset when it opens only: a re-render with another asset changes nothing', async () => {
    let asset: VideoAsset | null = { videoKey: KEY_A, status: 'ready', durationSeconds: 5 };
    const net = fakeFetch();
    const h = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', initialAsset: asset }));
    expect(h.result.current.asset?.videoKey).toBe(KEY_A);
    asset = null;
    h.rerender();
    expect(h.result.current.phase).toBe('ready');
    act(() => h.result.current.reset(null));
    expect(h.result.current.phase).toBe('empty');
  });

  it('does not ask while the tab is hidden, and asks as soon as it shows again', async () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'processing' } });
    await tick(30_000);
    expect(h.net.calls).toHaveLength(0);
    hidden.mockReturnValue('visible');
    h.net.answer(200, ready(KEY_A));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(h.net.calls).toHaveLength(1);
    expect(h.result.current.phase).toBe('ready');
    hidden.mockRestore();
  });

  it('keeps following through a dropped request, still converting and saying nothing, and recovers by itself', async () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'processing' } }, false, (net) => {
      net.drop();
      net.answer(200, ready(KEY_A));
    });
    await settle();
    expect(h.result.current.phase).toBe('converting');
    expect(h.result.current.failure).toBeNull();
    await tick(1000);
    expect(h.result.current.phase).toBe('ready');
  });

  it('stops on a 401 mid-conversion with a retry, and a retry asks again', async () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'processing' } }, false, (net) => net.answer(401, { error: 'Unauthorized' }));
    await settle();
    expect(h.result.current.failure).toMatchObject({ kind: 'session_expired', retryable: true });
    await tick(30_000);
    expect(h.net.calls).toHaveLength(1);
    h.net.answer(200, ready(KEY_A));
    act(() => h.result.current.retry());
    await settle();
    expect(h.result.current.phase).toBe('ready');
  });

  it('gives up with the unavailable sentence after six answers it cannot read', async () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'processing' } }, false, (net) => {
      for (let i = 0; i < 6; i += 1) net.answer(500, 'x');
    });
    await settle();
    await tick(40_000);
    expect(h.result.current.failure).toMatchObject({ kind: 'unavailable', retryable: true });
    expect(h.net.calls).toHaveLength(6);
  });

  it('a second file replaces the one being sent, and the first one answers late for nothing', async () => {
    const onChange = vi.fn();
    const h = setup({ onChange });
    act(() => h.result.current.pick(mp4File('one.mp4')));
    await settle();
    const first = FakeXhr.last();
    act(() => h.result.current.pick(mp4File('two.mp4')));
    await settle();
    expect(first.aborted).toBe(true);
    expect(FakeXhr.all).toHaveLength(2);
    first.respond(202, processing(KEY_B));
    await settle();
    expect(h.result.current.phase).toBe('sending');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sends the same file picked twice twice, each from the start', async () => {
    const h = setup();
    const file = mp4File();
    act(() => h.result.current.pick(file));
    await settle();
    act(() => h.result.current.pick(file));
    await settle();
    expect(FakeXhr.all).toHaveLength(2);
    expect(FakeXhr.all[0]?.aborted).toBe(true);
    expect(h.result.current.phase).toBe('sending');
  });

  it('abort() stops the send quietly and returns to what was there', async () => {
    const h = setup();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    act(() => h.result.current.abort());
    expect(h.result.current.phase).toBe('empty');
    expect(h.result.current.failure).toBeNull();
  });

  it('survives StrictMode: one send, one poll chain, and a settle that sticks', async () => {
    const h = setup({}, true, (net) => net.answer(200, ready(KEY_A)));
    act(() => h.result.current.pick(mp4File()));
    await settle();
    expect(FakeXhr.all).toHaveLength(1);
    act(() => FakeXhr.last().respond(202, processing(KEY_A)));
    await settle();
    expect(h.result.current.phase).toBe('ready');
    expect(h.net.calls).toHaveLength(1);
  });

  it('makes the poster url from the host and the core, only once ready', () => {
    const net = fakeFetch();
    const h = renderHook(() =>
      useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl, mediaUrl: (key) => `https://m.test/${key}` }), {
        subject: 'p1',
        initialAsset: { videoKey: KEY_A, status: 'ready', durationSeconds: 20 },
      }),
    );
    expect(h.result.current.posterUrl).toBe(`https://m.test/${KEY_A.replace(/video\.mp4$/, 'poster.webp')}`);
  });

  it('gives no poster url without mediaUrl', () => {
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'ready', durationSeconds: 20 } });
    expect(h.result.current.posterUrl).toBeNull();
  });

  it('moves the focus to the tile after a pick, a remove or a cancel, so a keyboard is not left on nothing', async () => {
    const land = document.createElement('div');
    land.tabIndex = -1;
    document.body.append(land);
    const h = setup({ initialAsset: { videoKey: KEY_A, status: 'ready', durationSeconds: 20 } });
    h.result.current.landRef.current = land;
    act(() => h.result.current.remove());
    expect(h.result.current.phase).toBe('empty');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus moves inside act(), synchronously; this is the behaviour under test, not a wait
    expect(document.activeElement).toBe(land);
    land.blur();
    act(() => h.result.current.pick(mp4File()));
    await settle();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus moves inside act(), synchronously; this is the behaviour under test, not a wait
    expect(document.activeElement).toBe(land);
    act(() => h.result.current.abort());
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus moves inside act(), synchronously; this is the behaviour under test, not a wait
    expect(document.activeElement).toBe(land);
    land.remove();
  });
});
