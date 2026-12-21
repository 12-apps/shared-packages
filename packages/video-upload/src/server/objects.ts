import type { StorageDriver } from '@12-apps/storage/server';

import type { VideoUploadCore } from '../core';
import type { ApiVideoUploadConfig, VideoRecords, VideoSettlement, VideoUploadLogger } from './ports';

/** What the server's parts work with: the host's config, bound to the core. */
export interface ServerDeps
  extends Pick<
    ApiVideoUploadConfig,
    'driver' | 'enqueue' | 'transcoder' | 'references' | 'onSettled'
  > {
  core: VideoUploadCore;
  records: VideoRecords;
  logger: VideoUploadLogger;
}

/** The three objects a video may occupy. */
export interface VideoObjects {
  video: string;
  poster: string;
  staging: string;
}

/** The keys beside `videoKey`. Throws on one this mount did not mint. */
export function objectsOf(core: VideoUploadCore, videoKey: string): VideoObjects {
  const poster = core.posterKeyOf(videoKey);
  const staging = core.stagingKeyOf(videoKey);
  if (poster === null || staging === null) {
    throw new Error(`${videoKey} is not a video key under ${core.keyPrefix}.`);
  }
  return { video: videoKey, poster, staging };
}

/** Delete `keys`, logging what would not go. Answers whether all of them went. */
export async function purge(
  deps: { driver: StorageDriver; logger: VideoUploadLogger },
  videoKey: string,
  keys: readonly string[],
): Promise<boolean> {
  const results = await Promise.allSettled(keys.map(async (key) => deps.driver.delete(key)));
  const failures = results.filter((result) => result.status === 'rejected');
  for (const { reason } of failures) {
    deps.logger.error('[video-upload] could not delete a stored object', { videoKey, error: reason });
  }
  return failures.length === 0;
}

/** Tell the host. Its own failure is logged: the video is settled either way. */
export async function notifySettled(
  deps: Pick<ServerDeps, 'onSettled' | 'logger'>,
  videoKey: string,
  result: VideoSettlement,
): Promise<void> {
  try {
    await deps.onSettled(videoKey, result);
  } catch (error) {
    deps.logger.error('[video-upload] onSettled failed', { videoKey, error });
  }
}
