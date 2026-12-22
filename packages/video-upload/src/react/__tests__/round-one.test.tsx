/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation, test-flakiness/no-focus-check, test-flakiness/await-async-events --
   `net`, `log` and the rendered screen are the locals of each test; the rule reads the names as shared state.
   The focus moves inside act(), synchronously: where it lands is the behaviour under test, not a wait. */
// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import { createVideoUploadCore } from '../../core';
import { createWebVideoUpload } from '../create-web-video-upload';
import { useBoundVideoUpload, type VideoAsset } from '../use-video-upload';
import { FakeXhr, KEY_A, KEY_B, MB, binding, core, fakeFetch, messages, mp4File, processing, ready } from './harness';

/** The state machine's answers to what a review found: each case names the finding it closes. */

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

const LABELS = { add: 'Video', sending: 'Sending', converting: 'Converting', ready: 'TV only', failed: 'Failed', offline: 'Offline' };
const proc = (key = KEY_A): VideoAsset => ({ videoKey: key, status: 'processing' });

/** A host screen the way a host writes it: the asset it saves is the asset it passes back. */
function screenOf(net: ReturnType<typeof fakeFetch>, initial: VideoAsset | null, log: (VideoAsset | null)[] = []) {
  const web = createWebVideoUpload({ apiBase: '/api', core, fetchImpl: net.fetchImpl, xhrFactory: () => new FakeXhr() as never });
  function Screen() {
    const [saved, setSaved] = useState<VideoAsset | null>(initial);
    const upload = web.useVideoUpload({
      subject: 'p1',
      initialAsset: saved,
      onChange: (next) => {
        log.push(next);
        setSaved(next);
      },
    });
    return (
      <>
        <web.VideoUploadTile upload={upload} labels={LABELS} />
        <web.VideoUploadActions upload={upload} />
        <i data-testid="phase">{upload.phase}</i>
        <i data-testid="saved">{saved?.status ?? 'none'}</i>
      </>
    );
  }
  return render(<Screen />);
}
const text = (id: string) => screen.getByTestId(id).textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pickFile = async () => {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [mp4File()], configurable: true });
  fireEvent.change(input);
  await settle();
};

describe('round 1', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    FakeXhr.reset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('R1-code-1: the host changes its asset during a send', () => {
    it('aborts the send, and nothing of it reaches the new onChange; the tile shows the new asset', async () => {
      const net = fakeFetch();
      const first = vi.fn();
      const second = vi.fn();
      const h = renderHook(
        (o: { subject: string; asset: VideoAsset; onChange: (x: VideoAsset | null) => void }) => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: o.subject, initialAsset: o.asset, onChange: o.onChange }),
        { initialProps: { subject: 'p1', asset: { videoKey: KEY_A, status: 'ready' } as VideoAsset, onChange: first } },
      );
      act(() => h.result.current.pick(mp4File()));
      await settle();
      const sent = FakeXhr.last();
      h.rerender({ subject: 'p2', asset: { videoKey: KEY_B, status: 'ready' }, onChange: second });
      expect(sent.aborted).toBe(true);
      expect(h.result.current.asset?.videoKey).toBe(KEY_B);
      act(() => sent.respond(202, processing(KEY_A)));
      await settle();
      expect([first.mock.calls.length, second.mock.calls.length, h.result.current.phase]).toEqual([0, 0, 'ready']);
    });

    it('also when the host goes to no video at all', async () => {
      const net = fakeFetch();
      const h = renderHook((o: { subject: string; asset: VideoAsset | null }) => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: o.subject, initialAsset: o.asset }), {
        initialProps: { subject: 'p1', asset: { videoKey: KEY_A, status: 'ready' } as VideoAsset | null },
      });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p2', asset: null });
      expect(FakeXhr.last().aborted).toBe(true);
      expect(h.result.current.phase).toBe('empty');
    });

    it('a re-render with the same key goes on sending, and the host is told', async () => {
      const net = fakeFetch();
      const onChange = vi.fn();
      const h = renderHook((o: { subject: string; asset: VideoAsset }) => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: o.subject, initialAsset: o.asset, onChange }), {
        initialProps: { subject: 'p1', asset: { videoKey: KEY_A, status: 'ready' } as VideoAsset },
      });
      act(() => h.result.current.pick(mp4File()));
      await settle();
      h.rerender({ subject: 'p1', asset: { videoKey: KEY_A, status: 'ready' } });
      expect(FakeXhr.last().aborted).toBe(false);
      expect(h.result.current.phase).toBe('sending');
      act(() => FakeXhr.last().respond(202, processing(KEY_B)));
      await settle();
      expect(onChange).toHaveBeenCalledWith({ videoKey: KEY_B, status: 'processing' });
    });
  });

  describe('R1-code-2 and R1-ui-4: Close and cancel never lose a video', () => {
    it('Close on the message of a lost status run closes only the message: the video is still followed and still the host\'s', async () => {
      const net = fakeFetch();
      const log: (VideoAsset | null)[] = [];
      for (let i = 0; i < 6; i += 1) net.drop();
      screenOf(net, proc(), log);
      await settle();
      await tick(15_000);
      expect(text('phase')).toBe('converting');
      expect(screen.getByRole('alert')).toBeTruthy();
      net.answer(200, ready(KEY_A));
      press('Fechar');
      await settle();
      expect(text('phase')).toBe('converting');
      expect(screen.queryAllByRole('alert')).toHaveLength(0);
      await tick(15_000);
      expect(text('phase')).toBe('ready');
      expect(log.filter((x) => x === null)).toHaveLength(0);
    });

    it('Close on a session message over a conversion goes back to the conversion, followed again, the host untold', async () => {
      const net = fakeFetch();
      const log: (VideoAsset | null)[] = [];
      net.answer(401, {});
      screenOf(net, null, log);
      await pickFile();
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      expect(text('phase')).toBe('failed');
      net.answer(200, ready(KEY_A));
      press('Fechar');
      await settle();
      expect(text('phase')).toBe('ready');
      expect(log.filter((x) => x === null)).toHaveLength(0);
    });

    it('cancelling a replacement picked over a converting video returns to it, followed', async () => {
      const net = fakeFetch();
      const h = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', initialAsset: proc() }));
      await settle();
      act(() => h.result.current.pick(mp4File()));
      await settle();
      expect(h.result.current.phase).toBe('sending');
      net.answer(200, ready(KEY_A));
      act(() => h.result.current.abort());
      await settle();
      expect(h.result.current.phase).toBe('ready');
      expect(h.result.current.asset?.videoKey).toBe(KEY_A);
    });

    it('Close on a failed asset the host holds clears it for the host too', async () => {
      const net = fakeFetch();
      const log: (VideoAsset | null)[] = [];
      screenOf(net, { videoKey: KEY_A, status: 'failed', reason: 'too_long' }, log);
      press('Fechar');
      await settle();
      expect([text('phase'), text('saved'), log]).toEqual(['empty', 'none', [null]]);
    });
  });

  describe('R1-code-3: only visible time counts', () => {
    it('a tab hidden past the limit asks once when it comes back, and finds the video ready', async () => {
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
      const net = fakeFetch();
      net.answer(200, processing(KEY_A));
      net.answer(200, ready(KEY_A));
      screenOf(net, proc());
      await settle();
      visibility.mockReturnValue('hidden');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await tick(16 * 60_000);
      visibility.mockReturnValue('visible');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await settle();
      expect([text('phase'), net.calls.length]).toEqual(['ready', 2]);
    });

    it('fifteen visible minutes of "still converting" end with the slow-conversion sentence', async () => {
      const net = fakeFetch();
      for (let i = 0; i < 200; i += 1) net.answer(200, processing(KEY_A));
      const h = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', initialAsset: proc() }));
      await settle();
      await tick(14 * 60_000);
      expect(h.result.current.phase).toBe('converting');
      await tick(2 * 60_000);
      expect(h.result.current.failure).toMatchObject({ kind: 'conversion_slow', retryable: true });
    });
  });

  describe('R1-code-4: a lost status poll is not a failed upload', () => {
    it('one lost poll keeps "converting" with no sentence, and the next answer is read as usual', async () => {
      const net = fakeFetch();
      net.drop();
      net.answer(200, ready(KEY_A));
      const h = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', initialAsset: proc() }));
      await settle();
      expect(h.result.current.phase).toBe('converting');
      expect(h.result.current.failure).toBeNull();
      await tick(1000);
      expect(h.result.current.phase).toBe('ready');
    });

    it('a long run of losses says what is true of a conversion, keeps the video, and a good answer clears it', async () => {
      const net = fakeFetch();
      for (let i = 0; i < 6; i += 1) net.drop();
      screenOf(net, proc());
      await settle();
      await tick(15_000);
      expect(text('phase')).toBe('converting');
      expect(screen.getByRole('alert').textContent).toContain(messages.status_unreachable);
      expect(screen.getByRole('button', { name: 'Remover vídeo' })).toBeTruthy();
      net.answer(200, processing(KEY_A));
      await tick(15_000);
      expect(screen.queryAllByRole('alert')).toHaveLength(0);
    });
  });

  describe('R1-code-5: a removal closes the run at once', () => {
    it('an answer that is already in when remove() is called outside a DOM event never reaches the host', async () => {
      (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = false;
      vi.useRealTimers();
      const net = fakeFetch();
      const give = net.defer();
      const log: (VideoAsset | null)[] = [];
      let upload!: ReturnType<typeof useBoundVideoUpload>;
      function Host() {
        const [saved, setSaved] = useState<VideoAsset | null>(proc());
        upload = useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), {
          subject: 'p1',
          initialAsset: saved,
          onChange: (next) => {
            log.push(next);
            setSaved(next);
          },
        });
        return null;
      }
      const root = createRoot(document.createElement('div'));
      root.render(<Host />);
      // eslint-disable-next-line test-flakiness/no-unconditional-wait -- real timers here on purpose: the proof is that nothing arrives later, there is no state to wait for
      await new Promise((resolve) => setTimeout(resolve, 50));
      give(200, ready(KEY_A));
      upload.remove();
      // eslint-disable-next-line test-flakiness/no-unconditional-wait -- real timers here on purpose: the proof is that nothing arrives later, there is no state to wait for
      await new Promise((resolve) => setTimeout(resolve, 50));
      root.unmount();
      (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
      expect(log).toEqual([null]);
    });
  });

  describe('R1-code-6 and R1-code-15: the focus is never lost, and never stolen later', () => {
    it('lands on the tile after a pick, a retry and a close', async () => {
      const net = fakeFetch();
      const where = () => (document.activeElement === document.body ? 'BODY' : (document.activeElement?.getAttribute('data-testid') ?? '?'));
      screenOf(net, null);
      screen.getByRole('button', { name: 'Video' }).focus();
      await pickFile();
      expect(where()).toBe('video-upload-tile');
      act(() => FakeXhr.last().fail());
      await settle();
      const retry = screen.getByRole('button', { name: 'Tentar de novo' });
      retry.focus();
      fireEvent.click(retry);
      await settle();
      expect(where()).toBe('video-upload-tile');
      act(() => FakeXhr.last().fail());
      await settle();
      const close = screen.getByRole('button', { name: 'Fechar' });
      close.focus();
      fireEvent.click(close);
      await settle();
      expect(where()).toBe('video-upload-tile');
    });

    it('a remove on an empty tile leaves no focus move waiting: the next pick lands once, a later answer steals nothing', async () => {
      const net = fakeFetch();
      const land = document.createElement('div');
      land.tabIndex = -1;
      document.body.append(land);
      const other = document.createElement('button');
      document.body.append(other);
      const h = renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1' }));
      h.result.current.landRef.current = land;
      act(() => h.result.current.remove());
      other.focus();
      await settle();
      expect(document.activeElement).toBe(other);
      act(() => h.result.current.pick(mp4File()));
      await settle();
      expect(document.activeElement).toBe(land);
      other.focus();
      act(() => FakeXhr.last().fail());
      await settle();
      expect(document.activeElement).toBe(other);
      land.remove();
      other.remove();
    });
  });

  describe('R1-code-7 and R1-ui-3: what a screen reader hears', () => {
    it('names both progress bars, announces a failure once, and keeps a polite region for the state', async () => {
      const net = fakeFetch();
      screenOf(net, null);
      await pickFile();
      expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Sending');
      act(() => FakeXhr.last().respond(202, processing(KEY_A)));
      await settle();
      expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Converting');
      expect(screen.getByTestId('video-upload-tile').getAttribute('role')).toBe('status');
      expect(screen.getByTestId('video-upload-tile').getAttribute('aria-live')).toBe('polite');
      cleanup();
      screenOf(net, { videoKey: KEY_A, status: 'failed', reason: 'too_long' });
      expect(screen.getAllByRole('alert')).toHaveLength(1);
    });
  });

  describe('R1-code-8: a video the host deleted', () => {
    it('says it no longer exists, offers no retry, and Close clears it for the host', async () => {
      const net = fakeFetch();
      const log: (VideoAsset | null)[] = [];
      net.answer(404, { error: 'not_found' });
      screenOf(net, proc(), log);
      await settle();
      expect(screen.getByRole('alert').textContent).toContain(messages.video_gone);
      expect(screen.queryAllByRole('button', { name: 'Tentar de novo' })).toHaveLength(0);
      press('Fechar');
      await settle();
      expect([text('phase'), text('saved'), log]).toEqual(['empty', 'none', [null]]);
    });
  });

  describe('R1-code-9: behaviours that had no test', () => {
    it('`online` asks at once, without waiting for the back-off', async () => {
      const net = fakeFetch();
      net.drop();
      renderHook(() => useBoundVideoUpload(binding({ fetchImpl: net.fetchImpl }), { subject: 'p1', initialAsset: proc() }));
      await settle();
      expect(net.calls).toHaveLength(1);
      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      await settle();
      expect(net.calls).toHaveLength(2);
    });

    it('the size is the core\'s: a core with a 1 MB limit refuses a 2 MB file the default would take', async () => {
      const small = createVideoUploadCore({ limits: { maxBytes: 1 * MB, maxSeconds: 20, outputMaxHeight: 1080, maxPerScope: 10 }, keyPrefix: 'videos' });
      const h = renderHook(() => useBoundVideoUpload(binding({ core: small }), { subject: 'p1' }));
      const file = mp4File();
      Object.defineProperty(file, 'size', { value: 2 * MB });
      act(() => h.result.current.pick(file));
      await settle();
      expect(FakeXhr.all).toHaveLength(0);
      expect(h.result.current.failure?.kind).toBe('too_large');
    });

    it('and a core with a 100 MB limit takes a 60 MB file, which a fixed 50 MB would refuse', async () => {
      const big = createVideoUploadCore({ limits: { maxBytes: 100 * MB, maxSeconds: 20, outputMaxHeight: 1080, maxPerScope: 10 }, keyPrefix: 'videos' });
      const h = renderHook(() => useBoundVideoUpload(binding({ core: big }), { subject: 'p1' }));
      const file = mp4File();
      Object.defineProperty(file, 'size', { value: 60 * MB });
      act(() => h.result.current.pick(file));
      await settle();
      expect(h.result.current.failure).toBeNull();
      expect(FakeXhr.all).toHaveLength(1);
    });
  });
});
