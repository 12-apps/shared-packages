import { describe, expect, it, vi } from 'vitest';

import { MP4_H264 } from '../../__tests__/fixtures';
import type { TranscodeResult } from '../ports';
import { FAKE_CONVERSION, createFakeTranscoder, createMemoryVideoRecords } from '../testing';
import { LIMITS, failsWith, harness, memoryDriver, uploaded } from './fixtures';

const READY = { status: 'ready', durationSeconds: 12.5, width: 1920, height: 1080 };

function converting(overrides: Partial<Extract<TranscodeResult, { ok: true }>>) {
  return createFakeTranscoder({ ...FAKE_CONVERSION, ...overrides } as TranscodeResult);
}

describe('processVideo', () => {
  it('converts, stores both objects, drops the original and tells the host', async () => {
    const transcoder = createFakeTranscoder(FAKE_CONVERSION);
    const { api, driver, records, leaves, onSettled, logged } = harness({ transcoder });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    expect(transcoder.calls).toEqual([{ original: MP4_H264, contentType: 'video/mp4', limits: LIMITS }]);
    expect((await records.get(videoKey))?.state).toEqual(READY);
    expect(leaves()).toEqual(['poster.webp', 'video.mp4']);
    expect(driver.objects.get(videoKey)?.contentType).toBe('video/mp4');
    expect(onSettled.mock.calls).toEqual([[videoKey, READY]]);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([
    ['throws', createFakeTranscoder(failsWith('exit 1')), 'conversion_failed', 1],
    ['fails', createFakeTranscoder({ ok: false, reason: 'conversion_failed', detail: 'exit 1' }), 'conversion_failed', 1],
    ['answers a zero width', converting({ width: 0 }), 'conversion_failed', 1],
    ['refuses the length', createFakeTranscoder({ ok: false, reason: 'too_long' }), 'too_long', 0],
    ['answers a video over the limit', converting({ durationSeconds: 61 }), 'too_long', 0],
  ])('keeps nothing and tells the host when the transcoder %s', async (_label, transcoder, reason, logs) => {
    const { api, records, leaves, onSettled, logged } = harness({ transcoder });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    const state = { status: 'failed', reason };
    expect((await records.get(videoKey))?.state).toEqual(state);
    expect(leaves()).toEqual([]);
    expect(onSettled.mock.calls).toEqual([[videoKey, state]]);
    expect(logged).toHaveBeenCalledTimes(logs);
    for (const [, context] of logged.mock.calls) expect(context).toMatchObject({ videoKey });
  });

  it("carries the transcoder's own words to the log", async () => {
    const transcoder = createFakeTranscoder({ ok: false, reason: 'conversion_failed', detail: 'moov atom not found' });
    const { api, logged } = harness({ transcoder });
    await api.processVideo(await uploaded(api));
    expect((logged.mock.calls[0]?.[1] as { error: Error }).error.message).toBe('moov atom not found');
  });

  it('carries the cause the transcoder explained to the record and the host, and still logs the detail', async () => {
    const transcoder = createFakeTranscoder({
      ok: false,
      reason: 'conversion_failed',
      detail: 'Picture size 7680x4320 exceeds specified max pixel count',
      cause: 'resolution_too_high',
    });
    const { api, records, onSettled, logged } = harness({ transcoder });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    const state = { status: 'failed', reason: 'conversion_failed', cause: 'resolution_too_high' };
    expect((await records.get(videoKey))?.state).toEqual(state);
    expect(onSettled.mock.calls).toEqual([[videoKey, state]]);
    expect((logged.mock.calls[0]?.[1] as { error: Error }).error.message).toContain('7680x4320');
  });

  it('fails a video whose original is gone, or whose result cannot be stored', async () => {
    const gone = harness();
    const goneKey = await uploaded(gone.api);
    gone.driver.objects.clear();
    await gone.api.processVideo(goneKey);

    const memory = memoryDriver();
    const full = harness({
      driver: {
        ...memory,
        put: (key, ...rest) => (key.endsWith('.webp') ? failsWith('bucket full')() : memory.put(key, ...rest)),
      },
    });
    const fullKey = await uploaded(full.api);
    await full.api.processVideo(fullKey);

    for (const [{ records, logged }, key] of [[gone, goneKey], [full, fullKey]] as const) {
      expect((await records.get(key))?.state).toEqual({ status: 'failed', reason: 'source_unreachable' });
      expect(logged).toHaveBeenCalledOnce();
    }
    expect([...memory.objects.keys()]).toEqual([]);
  });

  it('settles once when the queue delivers twice, together or later', async () => {
    const { api, records, leaves, onSettled } = harness();
    const videoKey = await uploaded(api);
    await Promise.all([api.processVideo(videoKey), api.processVideo(videoKey)]);
    await api.processVideo(videoKey);
    expect(onSettled).toHaveBeenCalledOnce();
    expect((await records.get(videoKey))?.state).toEqual(READY);
    expect(leaves()).toEqual(['poster.webp', 'video.mp4']);
  });

  it('keeps nothing when the video is reclaimed while it converts', async () => {
    const reclaimed: { now?: () => Promise<void> } = {};
    const transcoder = createFakeTranscoder(async () => {
      await reclaimed.now?.();
      return FAKE_CONVERSION;
    });
    const { api, records, leaves, onSettled } = harness({ transcoder });
    const videoKey = await uploaded(api);
    reclaimed.now = () => api.reclaim.deleteIfOrphaned('tenant-a', videoKey);
    await api.processVideo(videoKey);
    expect([records.all(), leaves(), onSettled.mock.calls]).toEqual([[], [], []]);
  });

  it('deletes what it stored on the retry that finds no row', async () => {
    const memory = createMemoryVideoRecords();
    const get = vi.fn(memory.get);
    const transcoder = createFakeTranscoder(async () => {
      await memory.remove(videoKey);
      get.mockRejectedValueOnce(new Error('db down'));
      return FAKE_CONVERSION;
    });
    const { api, leaves, onSettled } = harness({ transcoder, records: { ...memory, get } });
    const videoKey = await uploaded(api);
    await expect(api.processVideo(videoKey)).rejects.toThrow('db down');
    expect(leaves()).toContain('video.mp4');
    await api.processVideo(videoKey);
    expect([leaves(), onSettled.mock.calls]).toEqual([[], []]);
  });

  it('rejects until the objects of a reclaimed video are gone', async () => {
    const memory = memoryDriver();
    const remove = vi.fn(memory.delete).mockRejectedValueOnce(new Error('bucket down'));
    const { api, records } = harness({ driver: { ...memory, delete: remove } });
    const videoKey = await uploaded(api);
    await records.remove(videoKey);
    await memory.put(videoKey, new Uint8Array(1), 'video/mp4');
    await expect(api.processVideo(videoKey)).rejects.toThrow('still in storage');
    await api.processVideo(videoKey);
    expect([...memory.objects.keys()]).toEqual([]);
  });

  it('waits for a write still in flight before it cleans up after a failed one', async () => {
    const memory = memoryDriver();
    const put: typeof memory.put = async (key, ...rest) => {
      if (key.endsWith('.webp')) throw new Error('bucket full');
      // Slower than the other write's refusal and the clean-up after it.
      if (key.endsWith('.mp4')) await new Promise((resolve) => setImmediate(resolve));
      await memory.put(key, ...rest);
    };
    const { api } = harness({ driver: { ...memory, put } });
    await api.processVideo(await uploaded(api));
    await new Promise((resolve) => setImmediate(resolve));
    expect([...memory.objects.keys()]).toEqual([]);
  });

  it('does nothing for a key it holds no row for', async () => {
    const { api, onSettled, logged } = harness();
    await api.processVideo('videos/tenant-a/0b6c1f9e-3d2a-4c5b-8e7f-9a0b1c2d3e4f/video.mp4');
    expect([onSettled.mock.calls, logged.mock.calls]).toEqual([[], []]);
  });

  it('leaves the video settled when onSettled throws, and logs it', async () => {
    const { api, records, logged } = harness({ onSettled: failsWith('host hook') });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    expect((await records.get(videoKey))?.state).toEqual(READY);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey });
  });

  it('rejects when the row cannot be settled, keeping the original for a retry', async () => {
    const records = createMemoryVideoRecords();
    const { api, leaves, logged } = harness({ records: { ...records, update: failsWith('db down') } });
    const videoKey = await uploaded(api);
    await expect(api.processVideo(videoKey)).rejects.toThrow('db down');
    expect(leaves()).toContain('original');
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey });
  });
});
