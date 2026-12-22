/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation, test-flakiness/await-async-events --
   `net` and the rendered form are the locals of each test; the rule reads the names as shared state. */
// @vitest-environment jsdom
import { StrictMode, useState, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBoundVideoUpload, type VideoAsset, type VideoUploadState } from '../use-video-upload';
import { FakeXhr, KEY_A, KEY_B, MB, bigFile, binding, fakeFetch, mp4File, processing, ready } from './harness';

/**
 * Round 3: the hook owns its video. `initialAsset` is read when it opens and when the subject
 * changes; the host says it changed the video with `reset`; a view that starts again is followed.
 */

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
  initialAsset: VideoAsset | null;
  onChange?: (asset: VideoAsset | null) => void;
}
const mount = (net: ReturnType<typeof fakeFetch>, props: Props, strict = false) =>
  renderHook((p: Props) => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), p), {
    initialProps: props,
    wrapper: strict ? ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode> : undefined,
  });

const A: VideoAsset = { videoKey: KEY_A, status: 'ready' };
const pA: VideoAsset = { videoKey: KEY_A, status: 'processing' };
const pB: VideoAsset = { videoKey: KEY_B, status: 'processing' };
const show = (h: { result: { current: VideoUploadState } }) => [h.result.current.phase, h.result.current.asset?.videoKey ?? null];

describe('round 3: the hook owns its video', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('R3-code-1: a view that starts again is followed', () => {
    it.each([false, true])('N1: the same converting video under another subject is followed (strict %s)', async (strict) => {
      const net = fakeFetch();
      net.answer(200, processing(KEY_A));
      const onChange = vi.fn();
      const h = mount(net, { subject: 'new', initialAsset: pA }, strict);
      await settle();
      const before = net.calls.length;
      for (let i = 0; i < 3; i += 1) net.answer(200, ready(KEY_A));
      h.rerender({ subject: 'p1', initialAsset: pA, onChange });
      await settle();
      await tick(120_000);
      expect([h.result.current.phase, net.calls.length > before, onChange.mock.calls.length]).toEqual(['ready', true, 1]);
    });

    it('N1b: a product created under a draft id, saved, keeps its conversion followed under the new id', async () => {
      const net = fakeFetch();
      net.answer(200, processing(KEY_A));
      let up: VideoUploadState | undefined;
      let save: (() => void) | undefined;
      let saved: { id: string; v: VideoAsset | null } | undefined;
      function Form() {
        const [p, setP] = useState<{ id: string; v: VideoAsset | null }>({ id: 'draft', v: null });
        saved = p;
        save = () => setP((q) => ({ ...q, id: 'p1' }));
        up = useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), {
          subject: p.id,
          initialAsset: p.v,
          onChange: (v) => setP((q) => ({ ...q, v })),
        });
        return null;
      }
      render(<Form />);
      act(() => up?.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      expect(up?.phase).toBe('converting');
      const asked = net.calls.length;
      for (let i = 0; i < 3; i += 1) net.answer(200, ready(KEY_A));
      act(() => save?.());
      await tick(30 * 60_000);
      expect([up?.phase, saved?.v?.status, up?.failure, net.calls.length > asked]).toEqual(['ready', 'ready', null, true]);
    });

    it('N2: pick and cancel in one tick over a conversion go on following it', async () => {
      const net = fakeFetch();
      net.answer(200, processing(KEY_A));
      const h = mount(net, { subject: 'p1', initialAsset: pA });
      await settle();
      net.answer(200, ready(KEY_A));
      net.answer(200, ready(KEY_A));
      act(() => {
        h.result.current.pick(mp4File());
        h.result.current.abort();
      });
      await tick(120_000);
      expect(h.result.current.phase).toBe('ready');
    });
  });

  describe('R3-code-2: a host that did not reset is never read, and one that did is', () => {
    it('N3: remove, then the host discards its changes: reset gives the saved video back', async () => {
      let up: VideoUploadState | undefined;
      let host: VideoAsset | null = A;
      function Form() {
        const [v, setV] = useState<VideoAsset | null>(A);
        host = v;
        up = useBoundVideoUpload(binding({ fetchImpl: fakeFetch().fetchImpl }), { subject: 'p1', initialAsset: v, onChange: setV });
        return (
          <button
            onClick={() => {
              setV(A);
              up?.reset(A);
            }}
          >
            Descartar
          </button>
        );
      }
      render(<Form />);
      act(() => up?.remove());
      await settle();
      expect([up?.phase, host]).toEqual(['empty', null]);
      fireEvent.click(screen.getByText('Descartar'));
      await settle();
      await tick(60_000);
      expect([up?.phase, up?.asset?.videoKey, (host as VideoAsset | null)?.videoKey]).toEqual(['ready', KEY_A, KEY_A]);
    });

    it('N4: a stale refetch (saved B, then none, then B) changes nothing, and the follow lives', async () => {
      const net = fakeFetch();
      const h = mount(net, { subject: 'p1', initialAsset: null });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      net.answer(200, processing(KEY_B));
      act(() => FakeXhr.last().respond(202, processing(KEY_B)));
      await settle();
      net.answer(200, ready(KEY_B));
      h.rerender({ subject: 'p1', initialAsset: pB });
      h.rerender({ subject: 'p1', initialAsset: null });
      h.rerender({ subject: 'p1', initialAsset: pB });
      expect(show(h)).toEqual(['converting', KEY_B]);
      await tick(60_000);
      expect(show(h)).toEqual(['ready', KEY_B]);
    });

    it('N5: the same with a replaced video', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', initialAsset: A });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_B)));
      await settle();
      h.rerender({ subject: 'p1', initialAsset: pB });
      h.rerender({ subject: 'p1', initialAsset: A });
      h.rerender({ subject: 'p1', initialAsset: pB });
      expect(show(h)).toEqual(['converting', KEY_B]);
    });

    it('reset to a converting video follows it, and the host is not told of the start', async () => {
      const net = fakeFetch();
      net.answer(200, ready(KEY_B));
      const onChange = vi.fn();
      const h = mount(net, { subject: 'p1', initialAsset: null, onChange });
      act(() => h.result.current.reset(pB));
      expect(h.result.current.phase).toBe('converting');
      await settle();
      await tick(1_000);
      expect([h.result.current.phase, onChange.mock.calls.length]).toEqual(['ready', 1]);
    });
  });

  describe('R3-code-3: a failed replacement', () => {
    it('N6: the host clears the video and resets: Close shows nothing of the discarded one', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', initialAsset: A });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().fail());
      await settle();
      expect(h.result.current.phase).toBe('offline');
      act(() => h.result.current.reset(null));
      expect(show(h)).toEqual(['empty', null]);
      act(() => h.result.current.dismissFailure());
      await settle();
      expect(show(h)).toEqual(['empty', null]);
    });

    it('N7: the host passing none during a replacement is not read; cancel returns to the video', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', initialAsset: A });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p1', initialAsset: null });
      act(() => h.result.current.abort());
      expect(show(h)).toEqual(['ready', KEY_A]);
    });

    it('N12: failed replacement over an upload, the host discards and resets: Close tells the host nothing', async () => {
      const net = fakeFetch();
      let up: VideoUploadState | undefined;
      let host: VideoAsset | null = null;
      const told = vi.fn();
      function Form() {
        const [v, setV] = useState<VideoAsset | null>(null);
        host = v;
        up = useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), {
          subject: 'p1',
          initialAsset: v,
          onChange: (x) => {
            told(x);
            setV(x);
          },
        });
        return (
          <button
            onClick={() => {
              setV(null);
              up?.reset(null);
            }}
          >
            Descartar
          </button>
        );
      }
      render(<Form />);
      net.answer(200, processing(KEY_B));
      act(() => up?.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().respond(202, processing(KEY_B)));
      await settle();
      act(() => up?.pick(mp4File()));
      await settle();
      act(() => FakeXhr.last().fail());
      await settle();
      const calls = told.mock.calls.length;
      fireEvent.click(screen.getByText('Descartar'));
      await settle();
      for (let i = 0; i < 3; i += 1) net.answer(200, ready(KEY_B));
      act(() => up?.dismissFailure());
      await settle();
      await tick(60_000);
      expect([up?.phase, host, told.mock.calls.length]).toEqual(['empty', null, calls]);
    });
  });

  describe('the rest of the machine, as the review probed it', () => {
    it('N8: p1, p2, p1 in separate commits during a send retires the send, strict mode too', async () => {
      const onChange = vi.fn();
      const h = mount(fakeFetch(), { subject: 'p1', initialAsset: null, onChange }, true);
      act(() => h.result.current.pick(mp4File()));
      await settle();
      const sent = FakeXhr.last();
      h.rerender({ subject: 'p2', initialAsset: null, onChange });
      h.rerender({ subject: 'p1', initialAsset: null, onChange });
      act(() => sent.respond(202, processing(KEY_A)));
      await settle();
      expect([h.result.current.phase, onChange.mock.calls.length, sent.aborted]).toEqual(['empty', 0, true]);
    });

    it('N9: a subject change while the head is being read sends nothing', async () => {
      const h = mount(fakeFetch(), { subject: 'p1', initialAsset: null });
      act(() => h.result.current.pick(mp4File()));
      h.rerender({ subject: 'p2', initialAsset: null });
      await settle();
      expect([FakeXhr.all.length, h.result.current.phase]).toEqual([0, 'empty']);
    });

    it('N10: a slow conversion leaves nothing running; online and the tab ask nothing; retry starts one chain', async () => {
      const net = fakeFetch();
      for (let i = 0; i < 400; i += 1) net.answer(200, processing(KEY_A));
      const base = vi.getTimerCount();
      const h = mount(net, { subject: 'p1', initialAsset: pA });
      await settle();
      await tick(16 * 60_000);
      expect(h.result.current.failure?.kind).toBe('conversion_slow');
      const asked = net.calls.length;
      expect(vi.getTimerCount()).toBe(base);
      act(() => {
        window.dispatchEvent(new Event('online'));
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await tick(20 * 60_000);
      expect(net.calls.length).toBe(asked);
      act(() => {
        h.result.current.retry();
        h.result.current.retry();
      });
      await settle();
      expect([net.calls.length, vi.getTimerCount() - base]).toEqual([asked + 1, 1]);
      h.unmount();
      await tick(60_000);
      expect([net.calls.length, vi.getTimerCount() - base]).toEqual([asked + 1, 0]);
    });

    it('N11: a slow conversion, a 60 MB pick refused, Close: followed again', async () => {
      const net = fakeFetch();
      for (let i = 0; i < 400; i += 1) net.answer(200, processing(KEY_A));
      const h = mount(net, { subject: 'p1', initialAsset: pA });
      await settle();
      await tick(16 * 60_000);
      const asked = net.calls.length;
      act(() => h.result.current.pick(bigFile(60 * MB)));
      await settle();
      act(() => h.result.current.dismissFailure());
      await settle();
      expect([h.result.current.phase, h.result.current.failure, net.calls.length]).toEqual(['converting', null, asked + 1]);
    });
  });
});
