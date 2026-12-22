import { videoStateSchema } from '../lifecycle';
import type { VideoFailureCause, VideoFailureReason } from '../problems';
import { notifySettled, objectsOf, purge, type ServerDeps, type VideoObjects } from './objects';
import type { TranscodeResult, VideoRecord, VideoSettlement } from './ports';

/**
 * The conversion job's body.
 *
 * A queue may deliver a job twice, or late, so only the delivery whose
 * `records.update` moved the row settles the video, and the staged original goes
 * only AFTER that: deleted first, a second delivery already running would find it
 * gone and could record a failure over a good conversion.
 *
 * A delivery that did not settle the video, and finds it `failed` or without a row,
 * deletes every object it may have. When one would not go the job rejects: the row
 * may be gone, so no sweep would find that object, and only a retry can.
 */

function failed(reason: VideoFailureReason, cause?: VideoFailureCause): VideoSettlement {
  return cause ? { status: 'failed', reason, cause } : { status: 'failed', reason };
}

type Converted = Extract<TranscodeResult, { ok: true }>;

/** The original's bytes, or `null` when they could not be read back (logged). */
async function readOriginal(
  deps: ServerDeps,
  videoKey: string,
  staging: string,
): Promise<Uint8Array | null> {
  try {
    const original = await deps.driver.download(staging);
    if (!original) throw new Error('The staged original is not in storage.');
    return original.bytes;
  } catch (error) {
    deps.logger.error('[video-upload] could not read the original back', { videoKey, error });
    return null;
  }
}

/** Run the transcoder. A throw is a failed conversion, and both are logged. */
async function transcode(
  deps: ServerDeps,
  record: VideoRecord,
  original: Uint8Array,
): Promise<TranscodeResult> {
  const { videoKey, contentType } = record;
  try {
    const result = await deps.transcoder.transcode({ original, contentType, limits: deps.core.limits });
    if (!result.ok && result.reason === 'conversion_failed') {
      // Logged here, not thrown: a throw would drop the cause the converter explained.
      const error = new Error(result.detail ?? 'The transcoder gave no detail.');
      deps.logger.error('[video-upload] the conversion failed', { videoKey, error });
      return result.cause ? { ok: false, reason: 'conversion_failed', cause: result.cause } : { ok: false, reason: 'conversion_failed' };
    }
    return result;
  } catch (error) {
    deps.logger.error('[video-upload] the conversion failed', { videoKey, error });
    return { ok: false, reason: 'conversion_failed' };
  }
}

/** The state a finished conversion reaches, its numbers checked. */
function judge(deps: ServerDeps, videoKey: string, converted: Converted): VideoSettlement {
  const { durationSeconds, width, height } = converted;
  const ready = { status: 'ready', durationSeconds, width, height } as const;
  const parsed = videoStateSchema.safeParse(ready);
  if (!parsed.success) {
    deps.logger.error('[video-upload] the transcoder answered impossible numbers', {
      videoKey,
      error: parsed.error,
    });
    return failed('conversion_failed');
  }
  return deps.core.checkDuration(durationSeconds) ? failed('too_long') : ready;
}

/** Convert and store. The returned state is what the row should say. */
async function convert(
  deps: ServerDeps,
  record: VideoRecord,
  objects: VideoObjects,
): Promise<VideoSettlement> {
  const { videoKey } = record;
  const original = await readOriginal(deps, videoKey, objects.staging);
  if (!original) return failed('source_unreachable');
  const result = await transcode(deps, record, original);
  if (!result.ok) return failed(result.reason, result.cause);
  const state = judge(deps, videoKey, result);
  if (state.status === 'failed') return state;
  try {
    // Both are waited for: a write still in flight would land after the clean-up.
    const stored = await Promise.allSettled([
      deps.driver.put(objects.video, result.video, 'video/mp4'),
      deps.driver.put(objects.poster, result.poster, 'image/webp'),
    ]);
    for (const put of stored) if (put.status === 'rejected') throw put.reason;
    return state;
  } catch (error) {
    deps.logger.error('[video-upload] could not store the converted video', { videoKey, error });
    return failed('source_unreachable');
  }
}

/** Keep no object of a video that did not end `ready`. Rejects when one stays. */
async function discard(deps: ServerDeps, videoKey: string, objects: VideoObjects): Promise<void> {
  if (await purge(deps, videoKey, Object.values(objects))) return;
  throw new Error('Objects of a discarded video are still in storage.');
}

async function run(deps: ServerDeps, videoKey: string): Promise<void> {
  const objects = objectsOf(deps.core, videoKey);
  const record = await deps.records.get(videoKey);
  if (record?.state.status === 'ready') return;
  // Failed or reclaimed: an earlier delivery may have died after storing.
  if (record?.state.status !== 'processing') return discard(deps, videoKey, objects);
  const state = await convert(deps, record, objects);
  if (await deps.records.update(videoKey, state)) {
    await purge(deps, videoKey, state.status === 'ready' ? [objects.staging] : Object.values(objects));
    await notifySettled(deps, videoKey, state);
    return;
  }
  // Someone else settled it, or it was reclaimed. A `ready` video is made of the
  // objects this run may just have written again; anything else must keep none.
  const now = await deps.records.get(videoKey);
  if (now?.state.status !== 'ready') await discard(deps, videoKey, objects);
}

/**
 * Convert one video and settle its row. Rejects when `records` does, or when the
 * objects of a video that is failed or reclaimed would not go: a retry finishes both.
 */
export async function processVideo(deps: ServerDeps, videoKey: string): Promise<void> {
  try {
    await run(deps, videoKey);
  } catch (error) {
    deps.logger.error('[video-upload] could not process a video', { videoKey, error });
    throw error;
  }
}
