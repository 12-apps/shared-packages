import { VIDEO_SNIFF_BYTES } from '../formats';
import type { VideoUploadProblem } from '../problems';
import { objectsOf, purge, type ServerDeps } from './objects';

/**
 * From bytes in hand to a queued conversion. The row comes first: every stored
 * object then has a row the sweep can find it by.
 */

/** An upload that arrived whole. */
interface ReceivedUpload {
  scope: string;
  /** Minted for this upload. */
  videoKey: string;
  bytes: Uint8Array;
}

/** Undo an accepted upload whose conversion could not be queued. Never throws. */
async function abandon(deps: ServerDeps, videoKey: string, staging: string): Promise<void> {
  await purge(deps, videoKey, [staging]);
  try {
    await deps.records.update(videoKey, { status: 'failed', reason: 'source_unreachable' });
  } catch (error) {
    // The row stays `processing`; the sweep settles it.
    deps.logger.error('[video-upload] could not mark an abandoned upload', { videoKey, error });
  }
}

/** Store the original and queue its conversion. `null` when both happened. */
async function stageAndQueue(
  deps: ServerDeps,
  { scope, videoKey, bytes }: ReceivedUpload,
  contentType: string,
): Promise<VideoUploadProblem | null> {
  const { staging } = objectsOf(deps.core, videoKey);
  try {
    await deps.driver.put(staging, bytes, contentType);
    const { enqueued } = await deps.enqueue({ videoKey });
    if (!enqueued) throw new Error('The host did not queue the conversion job.');
    return null;
  } catch (error) {
    deps.logger.error('[video-upload] could not store or queue an upload', { videoKey, scope, error });
    await abandon(deps, videoKey, staging);
    return 'source_unreachable';
  }
}

/** Accept an upload, or say why not. Nothing is stored before the bytes pass. */
export async function acceptUpload(
  deps: ServerDeps,
  upload: ReceivedUpload,
): Promise<VideoUploadProblem | null> {
  const { scope, videoKey, bytes } = upload;
  const check = deps.core.checkUpload({
    head: bytes.subarray(0, VIDEO_SNIFF_BYTES),
    byteLength: bytes.byteLength,
  });
  if (!check.ok) return check.problem;
  const { contentType } = check.video;
  const created = await deps.records.create(
    { videoKey, scope, contentType, byteLength: bytes.byteLength },
    { maxPerScope: deps.core.limits.maxPerScope },
  );
  if (created === 'scope_full') return 'too_many_videos';
  return stageAndQueue(deps, upload, contentType);
}
