/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation, test-flakiness/await-async-events --
   `net` and the rendered screen are the locals of each test; the rule reads the names as shared state. */
// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWebVideoUpload } from '../create-web-video-upload';
import type { VideoAsset } from '../use-video-upload';
import type { VideoUploadTileLabels } from '../video-upload-tile';
import { FakeXhr, KEY_A, core, fakeFetch, messages, processing } from './harness';

/** A conversion that takes long is still converting: the tile says so, and Close or retry follows it again. */

const labels: VideoUploadTileLabels = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
};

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

describe('a slow conversion is still converting', () => {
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
      const [saved, setSaved] = useState<VideoAsset | null>({ videoKey: KEY_A, status: 'processing' });
      const upload = web.useVideoUpload({ subject: 'p1', initialAsset: saved, onChange: setSaved });
      return (
        <>
          <web.VideoUploadTile upload={upload} labels={labels} />
          <web.VideoUploadActions upload={upload} />
        </>
      );
    }
    return render(<Screen />);
  }
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const slow = async (net: ReturnType<typeof fakeFetch>) => {
    for (let i = 0; i < 400; i += 1) net.answer(200, processing(KEY_A));
    screenOf(net);
    await settle();
    await tick(16 * 60_000);
  };

  it('keeps the word "Convertendo" and the bar, with the sentence announced once and both buttons', async () => {
    const net = fakeFetch();
    await slow(net);
    const tile = screen.getByTestId('video-upload-tile');
    expect(tile.textContent).toContain(labels.converting);
    expect(tile.textContent).not.toContain(labels.failed);
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe(labels.converting);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain(messages.conversion_slow);
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeTruthy();
  });

  it('Close follows it again, and the 15 visible minutes count anew', async () => {
    const net = fakeFetch();
    await slow(net);
    const calls = net.calls.length;
    press('Fechar');
    await settle();
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(net.calls.length).toBeGreaterThan(calls);
    await tick(14 * 60_000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    await tick(2 * 60_000);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('Try again follows it again, and the 15 visible minutes count anew', async () => {
    const net = fakeFetch();
    await slow(net);
    const calls = net.calls.length;
    press('Tentar de novo');
    await settle();
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(net.calls.length).toBeGreaterThan(calls);
    await tick(14 * 60_000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    await tick(2 * 60_000);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
});
