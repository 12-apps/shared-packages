import { describe, expect, it, vi } from 'vitest';

import { MP4_H264, PNG } from '../../__tests__/fixtures';
import { SCOPE, harness, post, uploaded } from './fixtures';

const FROM_URL = '/uploads/video/from-url';
const GOOD = JSON.stringify({ sourceUrl: 'https://cdn.example/v.mp4' });

function answering(body: Uint8Array | null, init?: ResponseInit) {
  return vi.fn<(url: URL) => Promise<Response>>(async () => new Response(body as BodyInit | null, init));
}

describe('POST /uploads/video/from-url', () => {
  it('takes the upload path once the file is read', async () => {
    const source = answering(MP4_H264);
    const { api, records, enqueue, leaves } = harness({ fetch: () => source });
    const answer = await post(api, FROM_URL, GOOD);
    const [row] = records.all();
    expect(answer).toEqual({ status: 200, body: { data: { videoKey: row?.videoKey, status: 'processing' } } });
    expect(row?.byteLength).toBe(MP4_H264.byteLength);
    expect(source.mock.calls[0]?.[0].href).toBe('https://cdn.example/v.mp4');
    expect(enqueue).toHaveBeenCalledOnce();
    expect(leaves()).toEqual(['original']);
  });

  it("hands the host's wrapper a fetch that already refuses a private address", async () => {
    const recorded = vi.fn();
    const { api, records } = harness({
      fetch: (guarded) => (url, init) => {
        recorded(url.href);
        return guarded(url, init);
      },
    });
    const answer = await post(api, FROM_URL, JSON.stringify({ sourceUrl: 'https://127.0.0.1/v' }));
    expect(answer).toMatchObject({ status: 422, body: { problem: 'source_not_public' } });
    expect(recorded).toHaveBeenCalledOnce();
    expect(records.all()).toEqual([]);
  });

  it.each([
    ['too_large', 413, answering(new Uint8Array(2048))],
    ['not_a_video', 415, answering(PNG)],
    ['source_unavailable', 502, answering(null, { status: 404 })],
  ])('refuses with %s and stores nothing', async (problem, status, source) => {
    const { api, records, leaves, logged } = harness({ fetch: () => source });
    expect(await post(api, FROM_URL, GOOD)).toMatchObject({ status, body: { problem } });
    expect([records.all(), leaves(), logged.mock.calls]).toEqual([[], [], []]);
  });

  it('does not fetch for a full scope', async () => {
    const source = answering(MP4_H264);
    const { api } = harness({ fetch: () => source });
    await uploaded(api);
    await uploaded(api);
    expect(await post(api, FROM_URL, GOOD)).toMatchObject({ status: 409, body: { problem: 'too_many_videos' } });
    expect(source).not.toHaveBeenCalled();
  });

  it('logs a failure a bad link does not explain', async () => {
    const { api, logged } = harness({ fetch: () => () => Promise.reject(new TypeError('defect')) });
    expect(await post(api, FROM_URL, GOOD)).toMatchObject({ status: 502 });
    expect(logged.mock.calls[0]?.[1]).toMatchObject({
      scope: SCOPE,
      videoKey: expect.stringContaining(`videos/${SCOPE}/`) as string,
    });
  });

  it.each(['', 'not json', '{}', '{"sourceUrl":1}', '{"sourceUrl":"https://a.example","x":1}', ' '.repeat(20_000)])(
    'answers 400 for a body it cannot read',
    async (body) => {
      expect(await post(harness().api, FROM_URL, body)).toEqual({ status: 400, body: { error: 'invalid_body' } });
    },
  );

  it('refuses a caller who may not upload', async () => {
    expect(await post(harness().api, FROM_URL, GOOD, { scope: SCOPE, mayUpload: false })).toMatchObject({ status: 403 });
  });
});
