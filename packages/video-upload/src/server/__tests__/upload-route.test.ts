import { describe, expect, it, vi } from 'vitest';

import { MP4_H264, PNG } from '../../__tests__/fixtures';
import { VideoUploadConfigError } from '../../limits';
import { createMemoryVideoRecords } from '../testing';
import { LIMITS, SCOPE, failsWith, harness, memoryDriver, post, uploaded } from './fixtures';

const UPLOAD = '/uploads/video';

describe('POST /uploads/video', () => {
  it('answers processing, stages the original and queues exactly one job', async () => {
    const { api, driver, records, enqueue, leaves } = harness();
    const answer = await post(api, UPLOAD, MP4_H264);
    const [row] = records.all();
    expect(answer).toEqual({ status: 200, body: { data: { videoKey: row?.videoKey, status: 'processing' } } });
    expect(api.core.schemas.uploadAccepted.safeParse(answer.body).success).toBe(true);
    expect(row).toMatchObject({ scope: SCOPE, contentType: 'video/mp4', byteLength: MP4_H264.byteLength });
    expect(enqueue.mock.calls).toEqual([[{ videoKey: row?.videoKey }]]);
    expect(leaves()).toEqual(['original']);
    expect([...driver.objects.values()][0]?.bytes).toEqual(MP4_H264);
  });

  it('stops reading a body the moment it passes the cap', async () => {
    const { api, records, leaves } = harness();
    const pulled = vi.fn();
    const cancelled = vi.fn();
    const endless = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulled();
          controller.enqueue(new Uint8Array(LIMITS.maxBytes / 2));
        },
        cancel: cancelled,
      },
      { highWaterMark: 0 },
    );
    const answer = await post(api, UPLOAD, endless);
    expect(answer).toEqual({
      status: 413,
      body: { problem: 'too_large', error: expect.stringContaining('MB') as string },
    });
    expect(pulled).toHaveBeenCalledTimes(3);
    expect(cancelled).toHaveBeenCalledOnce();
    expect([records.all(), leaves()]).toEqual([[], []]);
  });

  it('refuses what is not a video before anything is stored', async () => {
    const { api, records, leaves, enqueue } = harness();
    for (const body of [PNG, null]) {
      expect(await post(api, UPLOAD, body)).toMatchObject({ status: 415, body: { problem: 'not_a_video' } });
    }
    expect([records.all(), leaves(), enqueue.mock.calls]).toEqual([[], [], []]);
  });

  it('refuses a full scope without reading its body, and no other scope', async () => {
    const { api, records } = harness();
    await uploaded(api);
    await uploaded(api);
    const pulled = vi.fn();
    const unread = new ReadableStream({ pull: pulled }, { highWaterMark: 0 });
    expect(await post(api, UPLOAD, unread)).toMatchObject({ status: 409, body: { problem: 'too_many_videos' } });
    expect(pulled).not.toHaveBeenCalled();
    expect(records.all()).toHaveLength(2);
    expect(await uploaded(api, 'tenant-b')).toContain('/tenant-b/');
  });

  it('lets one of two uploads that arrive together take the last place', async () => {
    const { api, leaves } = harness();
    await uploaded(api);
    const answers = await Promise.all([post(api, UPLOAD, MP4_H264), post(api, UPLOAD, MP4_H264)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(leaves()).toEqual(['original', 'original']);
  });

  it('does not count a failed or a reclaimed video', async () => {
    const { api, records } = harness();
    const [first, second] = [await uploaded(api), await uploaded(api)];
    await records.update(first, { status: 'failed', reason: 'too_long' });
    await api.reclaim.deleteIfOrphaned(SCOPE, second);
    await uploaded(api);
    await uploaded(api);
    expect(await records.countActive(SCOPE)).toBe(2);
  });

  it.each([
    ['the queue throws', { enqueue: failsWith('queue down') }],
    ['the queue refuses', { enqueue: async () => ({ enqueued: false }) }],
    ['the store is down', { driver: { ...memoryDriver(), put: failsWith('bucket down') } }],
  ])('refuses, logs the key and frees the place when %s', async (_label, broken) => {
    const { api, records, leaves, logged, onSettled } = harness(broken);
    expect(await post(api, UPLOAD, MP4_H264)).toMatchObject({
      status: 502,
      body: { problem: 'source_unreachable' },
    });
    const [row] = records.all();
    expect(row?.state).toEqual({ status: 'failed', reason: 'source_unreachable' });
    expect(leaves()).toEqual([]);
    expect(logged).toHaveBeenCalledOnce();
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey: row?.videoKey, scope: SCOPE });
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('still answers when the abandoned row cannot be marked either', async () => {
    const records = { ...createMemoryVideoRecords(), update: failsWith('db down') };
    const { api, logged } = harness({ records, enqueue: failsWith('queue down') });
    expect(await post(api, UPLOAD, MP4_H264)).toMatchObject({ status: 502 });
    expect(logged).toHaveBeenCalledTimes(2);
  });

  it('logs a failure of the records with the key, and lets the host answer it', async () => {
    const records = { ...createMemoryVideoRecords(), create: failsWith('db down') };
    const { api, logged, leaves } = harness({ records });
    await expect(post(api, UPLOAD, MP4_H264)).rejects.toThrow('db down');
    expect(logged.mock.calls[0]?.[1]).toMatchObject({
      videoKey: expect.stringContaining(`videos/${SCOPE}/`) as string,
      scope: SCOPE,
    });
    expect(leaves()).toEqual([]);
  });

  it('refuses a caller who may not upload, and words a refusal in the caller language', async () => {
    const messages = vi.fn(harness().config.messages);
    const { api } = harness({ messages });
    expect(await post(api, UPLOAD, MP4_H264, { scope: SCOPE, mayUpload: false })).toEqual({
      status: 403,
      body: { error: 'forbidden' },
    });
    const request = new Request('https://host.example/', { method: 'POST', body: PNG });
    await api.routes[0]?.handle({ actor: { scope: SCOPE, mayUpload: true }, params: {}, request, locale: 'en-US' });
    expect(messages).toHaveBeenCalledWith({ ...LIMITS, locale: 'en-US' });
  });
});

describe('createApiVideoUpload', () => {
  it.each([0, Number.NaN, 1.5, 2 ** 31])('refuses %s as sourceTimeoutMs at start-up', (sourceTimeoutMs) => {
    expect(() => harness({ sourceTimeoutMs })).toThrow(VideoUploadConfigError);
  });
});
