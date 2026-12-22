import { Hono } from 'hono';
import type { Context } from 'hono';

import { createApiVideoUpload, type ApiVideoUpload } from '../server/create-api-video-upload';
import type { ApiVideoUploadConfig, VideoUploadActor } from '../server/ports';

/**
 * `@12-apps/video-upload/hono`: the routes as a mountable router, behind its own
 * subpath with `hono` an optional peer.
 *
 *   const videos = videoUploadRouter({ …config, resolveActor });
 *   app.route('/api', videos.router);
 */

/**
 * Resolve the caller. `null` is unauthenticated and answers 401 before any
 * handler runs. The host's own gates (a plan, a read-only session) belong here
 * too, as `mayUpload: false`.
 */
export type ResolveVideoUploadActor = (
  c: Context,
) => Promise<VideoUploadActor | null> | VideoUploadActor | null;

export interface VideoUploadHonoConfig extends ApiVideoUploadConfig {
  resolveActor: ResolveVideoUploadActor;
  /** The 401 body's sentence: the host's words. */
  unauthenticatedMessage: string;
  /** The language of a request, handed to `messages`. Left out, `messages` gets none. */
  resolveLocale?: (c: Context) => string | undefined;
}

export interface VideoUploadHono extends ApiVideoUpload {
  router: Hono;
}

export function videoUploadRouter(config: VideoUploadHonoConfig): VideoUploadHono {
  const { resolveActor, unauthenticatedMessage, resolveLocale, ...apiConfig } = config;
  const api = createApiVideoUpload(apiConfig);
  const router = new Hono();
  for (const route of api.routes) {
    router.on(route.method, route.path, async (c) => {
      const actor = await resolveActor(c);
      if (!actor) return c.json({ error: unauthenticatedMessage }, 401);
      const { status, body } = await route.handle({
        actor,
        params: c.req.param() as Record<string, string | undefined>,
        request: c.req.raw,
        locale: resolveLocale?.(c),
      });
      return c.json(body as Record<string, unknown>, status as 200);
    });
  }
  return { ...api, router };
}
