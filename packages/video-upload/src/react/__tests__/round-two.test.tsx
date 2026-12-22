/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation, test-flakiness/await-async-events --
   `net`, `log` and the rendered screen are the locals of each test; the rule reads the names as shared state. */
// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWebVideoUpload } from '../create-web-video-upload';
import { useBoundVideoUpload, type VideoAsset } from '../use-video-upload';
import { FakeXhr, KEY_A, KEY_B, binding, core, fakeFetch, messages, mp4File, processing, ready } from './harness';

/** What the second review found, one case per finding. The same subject is one product; another subject is another one. */

const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
const settle = async () => {
  await act(async () => {
    await turn();
    await turn();
    await vi.advanceTimersByTimeAsync(0);
  });
};
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

interface Props {
  subject: string;
  asset: VideoAsset | null;
  onChange?: (asset: VideoAsset | null) => void;
}
const mount = (net: ReturnType<typeof fakeFetch>, props: Props) =>
  renderHook((p: Props) => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: p.subject, initialAsset: p.asset, onChange: p.onChange }), { initialProps: props });

const HELD: VideoAsset = { videoKey: KEY_A, status: 'ready' };
const proc = (key = KEY_A): VideoAsset => ({ videoKey: key, status: 'processing' });
const statuses = (onChange: ReturnType<typeof vi.fn>) =>
  onChange.mock.calls.map((call) => (call[0] as VideoAsset | null)?.status ?? null);

describe('round 2', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('R2-code-1: what the host passes back is never read as a change of mind', () => {
    it('a null that answers our removal, arriving during the next send, does not abort it', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD, onChange });
      act(() => h.result.current.remove());
      act(() => h.result.current.pick(mp4File()));
      await settle();
      expect(h.result.current.phase).toBe('sending');
      h.rerender({ subject: 'p1', asset: null, onChange });
      expect([FakeXhr.last().aborted, h.result.current.phase]).toEqual([false, 'sending']);
    });

    it('the key of an accepted upload, coming back while the next send runs, does not abort it', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: null, onChange });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p1', asset: proc(), onChange });
      expect([FakeXhr.last().aborted, h.result.current.phase]).toEqual([false, 'sending']);
    });

    it('a removed video never comes back when the host answers its accepted upload late', async () => {
      const net = fakeFetch();
      const onChange = vi.fn();
      const h = mount(net, { subject: 'p1', asset: null, onChange });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      act(() => h.result.current.remove());
      net.answer(200, ready(KEY_A));
      h.rerender({ subject: 'p1', asset: proc(), onChange });
      await settle();
      expect([h.result.current.phase, statuses(onChange)]).toEqual(['empty', ['processing', null]]);
      h.rerender({ subject: 'p1', asset: null, onChange });
      await settle();
      expect(h.result.current.phase).toBe('empty');
    });

    it('another asset passed under the same subject changes nothing: the host says so with reset', async () => {
      const other: VideoAsset = { videoKey: KEY_B, status: 'ready', durationSeconds: 9 };
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD });
      h.rerender({ subject: 'p1', asset: other });
      expect([h.result.current.phase, h.result.current.asset?.videoKey]).toEqual(['ready', KEY_A]);
      act(() => h.result.current.reset(other));
      expect([h.result.current.phase, h.result.current.asset?.videoKey]).toEqual(['ready', KEY_B]);
    });

    it('reset(null) clears the tile and never tells the host', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD, onChange });
      h.rerender({ subject: 'p1', asset: null, onChange });
      expect(h.result.current.phase).toBe('ready');
      act(() => h.result.current.reset(null));
      expect([h.result.current.phase, h.result.current.asset]).toEqual(['empty', null]);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('reset during a send stops the send and shows the asset; a cancel then has nothing to return to', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: null, onChange });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      const sent = FakeXhr.last();
      act(() => h.result.current.reset({ videoKey: KEY_B, status: 'ready', durationSeconds: 9 }));
      expect([sent.aborted, h.result.current.phase, h.result.current.asset?.videoKey]).toEqual([true, 'ready', KEY_B]);
      act(() => sent.respond(202, processing(KEY_A)));
      await settle();
      act(() => h.result.current.abort());
      expect([h.result.current.asset?.videoKey, onChange.mock.calls.length]).toEqual([KEY_B, 0]);
    });
  });

  describe('R2-code-2: another subject is a clean start', () => {
    it('a failed send, then a subject with no video: the tile is empty and a close finds nothing of the old one', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD, onChange: vi.fn() });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().fail());
      await settle();
      h.rerender({ subject: 'p2', asset: null, onChange: vi.fn() });
      await settle();
      const phase = h.result.current.phase;
      act(() => h.result.current.dismissFailure());
      expect([phase, h.result.current.phase, h.result.current.asset]).toEqual(['empty', 'empty', null]);
    });

    it('the file of the first subject is never sent for the second, and the second onChange hears nothing', async () => {
      const first = vi.fn();
      const second = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD, onChange: first });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().fail());
      await settle();
      h.rerender({ subject: 'p2', asset: null, onChange: second });
      await settle();
      act(() => h.result.current.retry());
      await settle();
      expect([FakeXhr.all.length, second.mock.calls, first.mock.calls]).toEqual([1, [], []]);
    });

    it('two subjects with no video: a send that failed for the first leaves nothing on the second', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', asset: null });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().fail());
      await settle();
      expect(h.result.current.failure).not.toBeNull();
      h.rerender({ subject: 'p2', asset: null });
      expect([h.result.current.phase, h.result.current.failure, h.result.current.asset]).toEqual(['empty', null, null]);
    });

    it('a send in flight is aborted by another subject, and its answer reaches no one', async () => {
      const first = vi.fn();
      const second = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: null, onChange: first });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p2', asset: HELD, onChange: second });
      expect([FakeXhr.last().aborted, h.result.current.phase]).toEqual([true, 'ready']);
      act(() => FakeXhr.last().respond(202, processing(KEY_B)));
      await settle();
      expect([first.mock.calls, second.mock.calls, h.result.current.asset?.videoKey]).toEqual([[], [], KEY_A]);
    });

    it('the same video under another subject is read again from the new asset', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', asset: HELD });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p2', asset: HELD });
      expect([FakeXhr.last().aborted, h.result.current.phase]).toEqual([true, 'ready']);
    });
  });

  describe('R2-code-4: cancel acts only on a send', () => {
    it('abort() while converting keeps following the conversion', async () => {
      const net = fakeFetch();
      net.answer(200, processing(KEY_A));
      net.answer(200, ready(KEY_A));
      const h = mount(net, { subject: 'p1', asset: proc() });
      await settle();
      act(() => h.result.current.abort());
      await tick(60_000);
      expect([h.result.current.phase, net.calls.length]).toEqual(['ready', 2]);
    });

    it('abort() after our own accept does not empty the tile the host holds', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', asset: null, onChange });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      h.rerender({ subject: 'p1', asset: proc(), onChange });
      act(() => h.result.current.abort());
      await settle();
      expect([h.result.current.phase, statuses(onChange)]).toEqual(['converting', ['processing']]);
    });

    it('abort() on a ready tile, an empty one and a failed one changes nothing', async () => {
      const ready = mount(fakeFetch(), { subject: 'p1', asset: HELD });
      act(() => ready.result.current.abort());
      expect(ready.result.current.phase).toBe('ready');
      const empty = mount(fakeFetch(), { subject: 'p1', asset: null });
      act(() => empty.result.current.abort());
      expect(empty.result.current.phase).toBe('empty');
      const failed = mount(fakeFetch(), { subject: 'p1', asset: { videoKey: KEY_B, status: 'failed', reason: 'too_long' } });
      const before = failed.result.current.failure;
      expect(failed.result.current.phase).toBe('failed');
      act(() => failed.result.current.abort());
      expect([failed.result.current.phase, failed.result.current.failure, failed.result.current.asset?.videoKey]).toEqual(['failed', before, KEY_B]);
    });
  });

  describe('R2-code-6: a conversion that takes long is not a server that cannot be reached', () => {
    const answers = (net: ReturnType<typeof fakeFetch>, count: number) => {
      for (let i = 0; i < count; i += 1) net.answer(200, processing(KEY_A));
    };

    it('after 15 visible minutes the person reads that it is taking longer, and retry asks again', async () => {
      const net = fakeFetch();
      answers(net, 200);
      const h = mount(net, { subject: 'p1', asset: proc() });
      await settle();
      await tick(16 * 60_000);
      expect(h.result.current.phase).toBe('converting');
      expect(h.result.current.failure).toMatchObject({ kind: 'conversion_slow', retryable: true, message: messages.conversion_slow });
      expect(messages.conversion_slow).not.toBe(messages.unavailable);
      const calls = net.calls.length;
      act(() => h.result.current.retry());
      await settle();
      expect(net.calls.length).toBe(calls + 1);
      expect([h.result.current.phase, h.result.current.failure]).toEqual(['converting', null]);
    });

    it('only visible time counts: 20 hidden minutes after 10 visible ones is not a long conversion', async () => {
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
      const net = fakeFetch();
      answers(net, 200);
      const h = mount(net, { subject: 'p1', asset: proc() });
      await settle();
      const change = () => act(() => void document.dispatchEvent(new Event('visibilitychange')));
      await tick(10 * 60_000);
      visibility.mockReturnValue('hidden');
      change();
      await tick(20 * 60_000);
      visibility.mockReturnValue('visible');
      change();
      await tick(30_000);
      expect([h.result.current.phase, h.result.current.failure]).toEqual(['converting', null]);
    });
  });
});

describe('R2-code-5: a follow gives back what it took', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** The listeners of the two targets a follow uses, counted live, and the timers it leaves. */
  function listeners() {
    const live = new Map<string, number>();
    const count = (name: string, by: number) => live.set(name, (live.get(name) ?? 0) + by);
    for (const target of [document, window]) {
      vi.spyOn(target, 'addEventListener').mockImplementation((...args: unknown[]) => void count(String(args[0]), 1));
      vi.spyOn(target, 'removeEventListener').mockImplementation((...args: unknown[]) => void count(String(args[0]), -1));
    }
    return () => [live.get('visibilitychange') ?? 0, live.get('online') ?? 0];
  }

  it.each(['ready', 'unmount', 'remove', 'another subject'])('after %s: no listener, no timer, no request left', async (how) => {
    const open = listeners();
    const net = fakeFetch();
    net.answer(200, processing(KEY_A));
    net.answer(200, how === 'ready' ? ready(KEY_A) : processing(KEY_A));
    const timers = vi.getTimerCount();
    const h = mount(net, { subject: 'p1', asset: proc() });
    await settle();
    expect(open()).toEqual([1, 1]);
    await tick(1000);
    await settle();
    // for all but `ready` the second answer is "still converting": the next question waits on a timer
    expect(vi.getTimerCount() > timers).toBe(how !== 'ready');
    if (how === 'remove') act(() => h.result.current.remove());
    if (how === 'another subject') h.rerender({ subject: 'p2', asset: null });
    if (how === 'unmount') h.unmount();
    await settle();
    const calls = net.calls.length;
    expect(open()).toEqual([0, 0]);
    expect(vi.getTimerCount()).toBe(timers);
    await tick(60_000);
    expect(net.calls.length).toBe(calls);
  });
});

describe('R2-ui-1: Close on the lost-answers message holds', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function screenOf(net: ReturnType<typeof fakeFetch>) {
    const web = createWebVideoUpload({ apiBase: '/api', core, fetchImpl: net.fetchImpl, xhrFactory: () => new FakeXhr() as never });
    function Screen() {
      const [saved, setSaved] = useState<VideoAsset | null>(proc());
      const upload = web.useVideoUpload({ subject: 'p1', initialAsset: saved, onChange: setSaved });
      return <web.VideoUploadActions upload={upload} />;
    }
    return render(<Screen />);
  }
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const lost = (net: ReturnType<typeof fakeFetch>, count: number) => {
    for (let i = 0; i < count; i += 1) net.drop();
  };

  it('three lost polls after Close bring nothing back, and the alert was announced once', async () => {
    const net = fakeFetch();
    lost(net, 10);
    screenOf(net);
    await settle();
    await tick(15_000);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    press('Fechar');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    const calls = net.calls.length;
    await tick(40_000);
    expect(net.calls.length).toBeGreaterThanOrEqual(calls + 3);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Remover vídeo' })).toBeTruthy();
  });

  it('after a good answer and six more lost ones the message may come back', async () => {
    const net = fakeFetch();
    lost(net, 6);
    net.answer(200, processing(KEY_A));
    lost(net, 8);
    screenOf(net);
    await settle();
    await tick(15_000);
    press('Fechar');
    await tick(10_000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    await tick(120_000);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('after the person asks again and six more lost answers it comes back too', async () => {
    const net = fakeFetch();
    lost(net, 20);
    screenOf(net);
    await settle();
    await tick(15_000);
    press('Tentar de novo');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    await tick(120_000);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
});
