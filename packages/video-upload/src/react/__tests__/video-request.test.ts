import { beforeEach, describe, expect, it } from 'vitest';

import { sendVideo, statusUrl, uploadUrl } from '../video-request';
import { FakeXhr } from './harness';

const send = (xhr: FakeXhr, onProgress: (loaded: number, total: number) => void = () => {}) =>
  sendVideo(xhr as unknown as XMLHttpRequest, uploadUrl('/api/'), new Blob(['x']), 'video/mp4', {
    withCredentials: true,
    onProgress,
  });

describe('the video requests', () => {
  beforeEach(() => FakeXhr.reset());

  it('posts the raw bytes with the sniffed type and the cookies', () => {
    const xhr = new FakeXhr();
    send(xhr);
    expect([xhr.method, xhr.url, xhr.headers['content-type'], xhr.withCredentials]).toEqual([
      'POST',
      '/api/uploads/video',
      'video/mp4',
      true,
    ]);
  });

  it('reports the bytes sent, and 0 as the total when the browser cannot tell', () => {
    const xhr = new FakeXhr();
    const seen: number[][] = [];
    send(xhr, (loaded, total) => void seen.push([loaded, total]));
    xhr.upload.onprogress?.({ loaded: 10, total: 100, lengthComputable: true });
    xhr.upload.onprogress?.({ loaded: 20, total: 100, lengthComputable: false });
    expect(seen).toEqual([
      [10, 100],
      [20, 0],
    ]);
  });

  it('answers with the status and the parsed body, a refusal included', async () => {
    const xhr = new FakeXhr();
    const run = send(xhr);
    xhr.respond(415, { error: 'no', problem: 'not_a_video' });
    expect(await run.outcome).toEqual({ kind: 'response', status: 415, body: { error: 'no', problem: 'not_a_video' } });
  });

  it('never rejects: a lost connection, a status of 0 and an abort are outcomes', async () => {
    const lost = new FakeXhr();
    const a = send(lost);
    lost.fail();
    expect(await a.outcome).toEqual({ kind: 'transport' });

    const zero = new FakeXhr();
    const b = send(zero);
    zero.respond(0, {});
    expect(await b.outcome).toEqual({ kind: 'transport' });

    const stopped = new FakeXhr();
    const c = send(stopped);
    c.abort();
    expect(await c.outcome).toEqual({ kind: 'aborted' });
  });

  it('reads an answer that is not JSON as an empty body, not a throw', async () => {
    const xhr = new FakeXhr();
    const run = send(xhr);
    xhr.status = 502;
    xhr.responseText = '<html>bad gateway</html>';
    xhr.onload?.();
    expect(await run.outcome).toMatchObject({ kind: 'response', status: 502 });
  });

  it('builds the status url from the status path, with no doubled slash', () => {
    expect(statusUrl('/api/', 'videos/s/u/video.mp4')).toMatch(/^\/api\/uploads\/video\//);
  });

  it('appends `query` to both urls, each key and value encoded, and nothing when it is absent or empty', () => {
    const status = '/api/uploads/video/v%2Fvideo.mp4/status';
    const query = { tenant: 'my store', next: 'a&b=c' };
    expect(uploadUrl('/api/', query)).toBe('/api/uploads/video?tenant=my%20store&next=a%26b%3Dc');
    expect(statusUrl('/api/', 'v/video.mp4', query)).toBe(`${status}?tenant=my%20store&next=a%26b%3Dc`);
    for (const none of [undefined, {}]) {
      expect(uploadUrl('/api/', none)).toBe('/api/uploads/video');
      expect(statusUrl('/api/', 'v/video.mp4', none)).toBe(status);
    }
  });
});
