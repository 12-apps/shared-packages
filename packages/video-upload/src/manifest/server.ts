/**
 * `@12-apps/video-upload/manifest/server`: the server capabilities.
 *
 * `http.create` is `createApiVideoUpload` with its routes in the wiring
 * contract's shape. Every one is `authenticated`: an upload and a status read
 * both belong to a scope, and the scope comes from the caller.
 */

import type { AnyServerManifest, WireRequest, WireRouteAnswer } from '@12-apps/wiring';

import {
  createApiVideoUpload,
  type ApiVideoUpload,
  type ApiVideoUploadConfig,
  type VideoUploadActor,
  type VideoUploadRoute,
} from '../server';

interface WireVideoUploadRoute extends Pick<VideoUploadRoute, 'method' | 'path'> {
  kind: 'authenticated';
  handle(request: WireRequest): Promise<WireRouteAnswer>;
}

function asWireRoute(route: VideoUploadRoute): WireVideoUploadRoute {
  return {
    method: route.method,
    path: route.path,
    kind: 'authenticated',
    handle: async ({ request, actor, params, locale }) => {
      if (!request) {
        throw new Error('@12-apps/video-upload needs the raw request: bind an adapter that forwards it.');
      }
      return route.handle({ actor: (actor ?? null) as VideoUploadActor | null, params, request, locale });
    },
  };
}

/** `createApiVideoUpload`, its routes re-shaped for the aggregate. */
export function createWireApiVideoUpload(
  config: ApiVideoUploadConfig,
): Omit<ApiVideoUpload, 'routes'> & { routes: WireVideoUploadRoute[] } {
  const api = createApiVideoUpload(config);
  return { ...api, routes: api.routes.map(asWireRoute) };
}

export const videoUploadServerManifest = {
  name: '@12-apps/video-upload',
  http: { create: createWireApiVideoUpload },
} as const satisfies AnyServerManifest;
