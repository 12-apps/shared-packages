import { once } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { FAKE_CONVERSION, createFakeTranscoder, createMemoryVideoRecords } from '../testing';
import { CREATED_AT, SCOPE, failsWith, harness, memoryDriver, uploaded } from './fixtures';

const claims = (answer: boolean) => ({ name: 'announcements', referenced: async () => answer });
const later = (): Date => new Date(CREATED_AT.getTime() + 1000);

describe('reclaim.deleteIfOrphaned', () => {
  it('deletes an unclaimed video and its row', async () => {
    const { api, records, leaves } = harness({ references: [claims(false)] });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect([records.all(), leaves()]).toEqual([[], []]);
  });

  it('keeps one a probe claims', async () => {
    const { api, records } = harness({ references: [claims(false), claims(true)] });
    await api.reclaim.deleteIfOrphaned(SCOPE, await uploaded(api));
    expect(records.all()).toHaveLength(1);
  });

  it("never touches another scope's video, and ignores an empty key", async () => {
    const { api, records, logged } = harness();
    const videoKey = await uploaded(api, 'tenant-b');
    await api.reclaim.deleteIfOrphaned(SCOPE, null);
    expect(logged).not.toHaveBeenCalled();
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect(records.all()).toHaveLength(1);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey, scope: SCOPE });
  });

  it('keeps the row when an object would not go, so the sweep finds it again', async () => {
    const { api, records, logged } = harness({ driver: { ...memoryDriver(), delete: failsWith('bucket down') } });
    const videoKey = await uploaded(api);
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect(records.all()).toHaveLength(1);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey });
  });

  it('logs, and never raises, a probe that fails or a claim that came too late', async () => {
    const down = harness({ references: [{ name: 'x', referenced: failsWith('db down') }] });
    await down.api.reclaim.deleteIfOrphaned(SCOPE, await uploaded(down.api));
    expect(down.logged).toHaveBeenCalledOnce();

    const referenced = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const late = harness({ references: [{ name: 'announcements', referenced }] });
    await late.api.reclaim.deleteIfOrphaned(SCOPE, await uploaded(late.api));
    expect((late.logged.mock.calls[0]?.[1] as { error: Error }).error.message).toContain('announcements');
  });
});

/** Records that run `meanwhile` once the objects are deleted and before the row is. */
function beforeRemove(meanwhile: (videoKey: string) => Promise<void>) {
  const inner = createMemoryVideoRecords(() => CREATED_AT);
  const remove = async (videoKey: string): Promise<void> => {
    await meanwhile(videoKey);
    await inner.remove(videoKey);
  };
  return { ...inner, remove };
}

/** A transcoder whose calls wait for `finish()`, except the first `free` ones. */
function heldTranscoder(free = 0) {
  const release = new AbortController();
  const transcoder = createFakeTranscoder(async () => {
    if (transcoder.calls.length > free && !release.signal.aborted) await once(release.signal, 'abort');
    return FAKE_CONVERSION;
  });
  return { transcoder, finish: () => release.abort() };
}

describe('a reclaim and a conversion at once', () => {
  it('leaves nothing, and announces nothing, when the job ends between the deletes and the row remove', async () => {
    const { transcoder, finish } = heldTranscoder();
    let job = Promise.resolve();
    const rows = beforeRemove(async () => {
      finish();
      await job;
    });
    const { api, leaves, onSettled } = harness({ transcoder, records: rows });
    const videoKey = await uploaded(api);
    job = api.processVideo(videoKey);
    await vi.waitFor(() => expect(transcoder.calls).toHaveLength(1));
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect([rows.all(), leaves(), onSettled.mock.calls]).toEqual([[], [], []]);
  });

  it('leaves nothing when a duplicate delivery rewrites a ready video in the same window', async () => {
    const { transcoder, finish } = heldTranscoder(1);
    let duplicate = Promise.resolve();
    const rows = beforeRemove(async () => {
      finish();
      await duplicate;
    });
    const { api, leaves, onSettled } = harness({ transcoder, records: rows });
    const videoKey = await uploaded(api);
    const first = api.processVideo(videoKey);
    duplicate = api.processVideo(videoKey);
    await first;
    expect((await rows.get(videoKey))?.state.status).toBe('ready');
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect([rows.all(), leaves()]).toEqual([[], []]);
    expect(onSettled).toHaveBeenCalledOnce();
  });

  it('leaves nothing when a job died after storing and is delivered again before the row goes', async () => {
    const rows = beforeRemove(async (videoKey) => {
      await driver.put(videoKey, new Uint8Array(1), 'video/mp4');
      await api.processVideo(videoKey);
    });
    const { api, driver, leaves } = harness({ records: rows });
    await api.reclaim.deleteIfOrphaned(SCOPE, await uploaded(api));
    expect([rows.all(), leaves()]).toEqual([[], []]);
  });

  it('deletes nothing when the row could not be retired', async () => {
    const rows = { ...createMemoryVideoRecords(), retire: failsWith('db down') };
    const { api, leaves, logged } = harness({ records: rows });
    const videoKey = await uploaded(api);
    await api.reclaim.deleteIfOrphaned(SCOPE, videoKey);
    expect([rows.all().length, leaves()]).toEqual([1, ['original']]);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey, scope: SCOPE });
  });
});

describe('reclaim.sweep', () => {
  it('fails a video whose job never came back, and tells the host', async () => {
    const { api, records, leaves, onSettled, logged } = harness();
    const videoKey = await uploaded(api);
    await api.reclaim.sweep(later());
    const state = { status: 'failed', reason: 'conversion_failed' };
    expect(records.all()).toMatchObject([{ videoKey, state }]);
    expect(leaves()).toEqual([]);
    expect(onSettled.mock.calls).toEqual([[videoKey, state]]);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey, scope: SCOPE });
    // Nothing claims it, so the next pass drops the failed row too.
    await api.reclaim.sweep(later());
    expect(records.all()).toEqual([]);
  });

  it('deletes an unclaimed ready video', async () => {
    const { api, records, leaves } = harness({ references: [claims(false)] });
    await api.processVideo(await uploaded(api));
    await api.reclaim.sweep(later());
    expect([records.all(), leaves()]).toEqual([[], []]);
  });

  it('keeps a claimed video, dropping only an original left behind', async () => {
    const { api, driver, records, leaves } = harness({ references: [claims(true)] });
    const videoKey = await uploaded(api);
    await api.processVideo(videoKey);
    await driver.put(videoKey.replace('video.mp4', 'original'), new Uint8Array(1), 'video/mp4');
    await api.reclaim.sweep(later());
    expect(records.all()).toHaveLength(1);
    expect(leaves()).toEqual(['poster.webp', 'video.mp4']);
  });

  it('keeps the row of a claimed failure, whose status is still read', async () => {
    const { api, records } = harness({ references: [claims(true)] });
    const videoKey = await uploaded(api);
    await records.update(videoKey, { status: 'failed', reason: 'too_long' });
    await api.reclaim.sweep(later());
    expect(records.all()).toHaveLength(1);
  });

  it('leaves a video newer than the cut alone', async () => {
    const { api, records } = harness();
    await uploaded(api);
    await api.reclaim.sweep(new Date(CREATED_AT.getTime() - 1000));
    expect(records.all()[0]?.state).toEqual({ status: 'processing' });
  });

  it('goes on past a video it could not handle, and logs a list it could not read', async () => {
    const referenced = vi.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValue(false);
    const { api, records, logged } = harness({ references: [{ name: 'x', referenced }] });
    const stuck = await uploaded(api);
    await api.processVideo(stuck);
    await api.processVideo(await uploaded(api));
    await api.reclaim.sweep(later());
    expect(records.all().map(({ videoKey }) => videoKey)).toEqual([stuck]);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey: stuck });

    const blind = harness({ records: { ...createMemoryVideoRecords(), listStale: failsWith('db down') } });
    await blind.api.reclaim.sweep(later());
    expect(blind.logged).toHaveBeenCalledOnce();
  });
});
