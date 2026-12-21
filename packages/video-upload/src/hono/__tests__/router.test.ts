import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';

import { MP4_H264, PNG } from '../../__tests__/fixtures';
import { videoStatusPath } from '../../paths';
import { ACTOR, failsWith, harness } from '../../server/__tests__/fixtures';
import { createMemoryVideoRecords } from '../../server/testing';
import { videoUploadRouter, type VideoUploadHonoConfig } from '../index';

/** The router mounted under a host's prefix, the caller read from a header. */
function mount(overrides: Partial<VideoUploadHonoConfig> = {}) {
  const parts = harness();
  const mounted = videoUploadRouter({
    ...parts.config,
    unauthenticatedMessage: 'Entre para enviar vídeos.',
    resolveActor: (c) => {
      const scope = c.req.header('x-scope');
      return scope ? { ...ACTOR, scope } : null;
    },
    ...overrides,
  });
  const app = new Hono();
  app.route('/api', mounted.router);
  const send = (path: string, init: RequestInit = {}, scope = ACTOR.scope): Promise<Response> =>
    Promise.resolve(app.request(`/api${path}`, { ...init, headers: { 'x-scope': scope } }));
  return { ...parts, videos: mounted, host: app, send };
}

async function keyOf(response: Response): Promise<string> {
  return ((await response.json()) as { data: { videoKey: string } }).data.videoKey;
}

describe('videoUploadRouter', () => {
  it('takes an upload from bytes to ready, read through the status route', async () => {
    const { send, videos } = mount();
    const response = await send('/uploads/video', { method: 'POST', body: MP4_H264 });
    expect(response.status).toBe(200);
    const videoKey = await keyOf(response);
    const status = async (): Promise<unknown> => (await send(videoStatusPath(videoKey))).json();
    expect(await status()).toEqual({ data: { videoKey, status: 'processing' } });
    await videos.processVideo(videoKey);
    const ready = await status();
    expect(videos.core.schemas.statusRead.parse(ready)).toEqual({
      data: { videoKey, status: 'ready', durationSeconds: 12.5, width: 1920, height: 1080 },
    });
  });

  it("answers another scope's key, a malformed one and an unknown one alike", async () => {
    const { send, videos } = mount();
    const videoKey = await keyOf(await send('/uploads/video', { method: 'POST', body: MP4_H264 }));
    const unknown = videos.core.mintKeys(ACTOR.scope).videoKey;
    const poster = videos.core.posterKeyOf(videoKey) ?? '';
    const answers = [
      await send(videoStatusPath(videoKey), {}, 'tenant-b'),
      await send(videoStatusPath(unknown)),
      await send(videoStatusPath(poster)),
      await send('/uploads/video/%E0%A4%A/status'),
    ];
    for (const answer of answers) {
      expect(answer.status).toBe(404);
      expect(await answer.json()).toEqual({ error: 'not_found' });
    }
  });

  it("answers a row the host files under another scope like one that is not there", async () => {
    const { send, videos, records } = mount();
    const { videoKey } = videos.core.mintKeys(ACTOR.scope);
    await records.create({ videoKey, scope: 'tenant-b', contentType: 'video/mp4', byteLength: 1 }, { maxPerScope: 1 });
    expect((await send(videoStatusPath(videoKey))).status).toBe(404);
  });

  it('routes the source URL apart from the upload', async () => {
    const { send } = mount({ fetch: () => async () => new Response(MP4_H264 as BodyInit) });
    const body = JSON.stringify({ sourceUrl: 'https://cdn.example/v.mp4' });
    expect((await send('/uploads/video/from-url', { method: 'POST', body })).status).toBe(200);
  });

  it('answers 401 in the host words before any handler runs', async () => {
    const { host, records } = mount();
    for (const [path, method] of [
      ['/uploads/video', 'POST'],
      ['/uploads/video/from-url', 'POST'],
      ['/uploads/video/x/status', 'GET'],
    ] as const) {
      const response = await host.request(`/api${path}`, { method });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'Entre para enviar vídeos.' });
    }
    expect(records.all()).toEqual([]);
  });

  it('words a refusal in the language the host resolves', async () => {
    const messages = vi.fn(harness().config.messages);
    const { send } = mount({ messages, resolveLocale: () => 'en-US' });
    const response = await send('/uploads/video', { method: 'POST', body: PNG });
    expect(response.status).toBe(415);
    expect(messages.mock.calls[0]?.[0].locale).toBe('en-US');
  });

  it('logs a status that could not be read, with its key', async () => {
    const records = { ...createMemoryVideoRecords(), get: failsWith('db down') };
    const { send, videos, logged } = mount({ records });
    const videoKey = videos.core.mintKeys(ACTOR.scope).videoKey;
    expect((await send(videoStatusPath(videoKey))).status).toBe(500);
    expect(logged.mock.calls[0]?.[1]).toMatchObject({ videoKey, scope: ACTOR.scope });
  });
});
