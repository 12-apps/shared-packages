/**
 * `@12-apps/video-upload` from a consumer: adopted through `@12-apps/wiring`, out
 * of the tarball, over `@12-apps/storage`'s own local-disk driver.
 *
 * What only this can see is the hops between tarballs: the guard that
 * `@12-apps/shared-helpers` ships compiled, storage's `download`, and the raw
 * request the host's bridge forwards. The lifecycle itself is the package's suite.
 */
import { videoStatusPath } from '@12-apps/video-upload';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createHarnessBackend, type HarnessBackend } from '../src/app';

/** The first bytes of an H.264 MP4. */
const MP4 = Buffer.from('\0\0\0\x20ftypisom\0\0\x02\0isomiso2avc1mp41', 'latin1');

let backend: HarnessBackend;

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

beforeEach(async () => {
  await backend.hosts.videoUpload.reset();
});

/** A request to the harness's own app, as a caller of `store-a`. */
const send = async (path: string, init: RequestInit = {}) =>
  backend.app.request(`/api${path}`, { ...init, headers: { 'x-video-scope': 'store-a' } });

describe('@12-apps/video-upload, adopted from its tarball', () => {
  it('takes a file from upload to ready through the disk and the job', async () => {
    const video = backend.hosts.videoUpload;
    const accepted = await send('/uploads/video', { method: 'POST', body: MP4 });
    expect(accepted.status).toBe(200);
    expect(video.jobs).toHaveLength(1);
    const videoKey = video.jobs[0] ?? '';
    await video.api.processVideo(videoKey);
    const status = await send(videoStatusPath(videoKey));
    expect(await status.json()).toMatchObject({ data: { videoKey, status: 'ready' } });
  });

  it('refuses a source URL on a private address', async () => {
    const video = backend.hosts.videoUpload;
    const body = JSON.stringify({ sourceUrl: 'https://localhost/v.mp4' });
    const refused = await send('/uploads/video/from-url', { method: 'POST', body });
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({ problem: 'source_not_public' });
    expect(video.jobs).toEqual([]);
  });

  it('asks for a caller, and leaves no capability unanswered', async () => {
    const video = backend.hosts.videoUpload;
    expect((await backend.app.request('/api/uploads/video', { method: 'POST' })).status).toBe(401);
    const statuses = new Map(video.report.packages[0]?.capabilities.map(({ kind, status }) => [kind, status]));
    expect(statuses.get('http')).toBe('bound');
    expect(statuses.get('observability')).toBe('bound');
    expect([...statuses.values()]).not.toContain('unanswered');
  });
});
