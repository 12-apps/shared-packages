import { createVideoUploadCore, type VideoUploadCore } from '../core';
import { VideoUploadConfigError } from '../limits';
import { createGuardedFetch } from './guarded-fetch';
import type { ApiVideoUploadConfig } from './ports';
import { processVideo } from './process-video';
import { createReclaim, type VideoReclaim } from './reclaim';
import { videoUploadRoutes, type VideoUploadRoute } from './routes';

/** The server half, bound to one host. */
export interface ApiVideoUpload {
  /** The core the routes use, for the host's own checks and tool schemas. */
  core: VideoUploadCore;
  routes: readonly VideoUploadRoute[];
  /** The conversion job's body. Rejects only when the host's `records` do. */
  processVideo(videoKey: string): Promise<void>;
  reclaim: VideoReclaim;
}

/** `setTimeout` runs a longer delay at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Bind the server half to a host's config. Throws `VideoUploadConfigError` at start-up. */
export function createApiVideoUpload(config: ApiVideoUploadConfig): ApiVideoUpload {
  const { limits, keyPrefix, fetch: wrapFetch, sourceTimeoutMs, ...host } = config;
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs <= 0 || sourceTimeoutMs > MAX_TIMEOUT_MS) {
    throw new VideoUploadConfigError(
      `sourceTimeoutMs must be a positive integer up to ${MAX_TIMEOUT_MS}, got ${String(sourceTimeoutMs)}.`,
    );
  }
  const core = createVideoUploadCore({ limits, keyPrefix });
  const deps = { ...host, core, sourceTimeoutMs, sourceFetch: wrapFetch(createGuardedFetch()) };
  return {
    core,
    routes: videoUploadRoutes(deps),
    processVideo: (videoKey) => processVideo(deps, videoKey),
    reclaim: createReclaim(deps),
  };
}
