import { z } from 'zod';

import { parseVideoKey } from './keys';
import {
  VIDEO_FAILURE_CAUSES,
  VIDEO_FAILURE_REASONS,
  type VideoFailureCause,
  type VideoFailureReason,
} from './problems';

/**
 * A stored video's life, and the wire shapes that carry it.
 *
 * An accepted upload is not yet a video anyone can play: the server converts
 * it first, so the upload answers with `processing` and the host polls the
 * status read (or is told by its realtime channel) until it turns `ready` or
 * `failed`. Only a `ready` video has a duration and dimensions, and they are
 * the CONVERTED file's, which is what plays.
 */

/** Where a stored video is in its life. */
export type VideoStatus = 'processing' | 'ready' | 'failed';

/** Every status, as a list. */
export const VIDEO_STATUSES: readonly VideoStatus[] = ['processing', 'ready', 'failed'];

/** A video's state: what each status carries, and nothing it does not. */
export type VideoState =
  | { status: 'processing' }
  | { status: 'ready'; durationSeconds: number; width: number; height: number }
  | { status: 'failed'; reason: VideoFailureReason; cause?: VideoFailureCause };

const positiveInt = z.number().int().positive();
const failureCause = z.enum(VIDEO_FAILURE_CAUSES as [VideoFailureCause, ...VideoFailureCause[]]);
const failureReason = z.enum(VIDEO_FAILURE_REASONS as [VideoFailureReason, ...VideoFailureReason[]]);

/**
 * The three states as strict objects, each with `extra` fields beside it: the
 * bare state and the status read are the same union, so they are built once.
 */
function stateVariants<Extra extends z.ZodRawShape>(extra: Extra) {
  return [
    z.strictObject({ ...extra, status: z.literal('processing') }),
    z.strictObject({
      ...extra,
      status: z.literal('ready'),
      durationSeconds: z.number().positive(),
      width: positiveInt,
      height: positiveInt,
    }),
    z.strictObject({
      ...extra,
      status: z.literal('failed'),
      reason: failureReason,
      // Absent on every failure the converter did not explain: a 1.2.0 body stays valid.
      cause: failureCause.optional(),
    }),
  ] as const;
}

/** A {@link VideoState}, as zod. Strict: a `ready` without dimensions is refused. */
export const videoStateSchema = z.discriminatedUnion('status', stateVariants({}));

/** A key this grammar minted under `prefix`: the schema a `videoKey` field uses. */
export function videoKeySchema(prefix: string): z.ZodString {
  return z.string().refine((key) => parseVideoKey(key, prefix)?.member === 'video', {
    message: 'Not a video key minted under this prefix.',
  });
}

/** What the upload route answers on success: `{ data: { videoKey, status } }`. */
export function uploadAcceptedSchema(prefix: string) {
  return z.strictObject({
    data: z.strictObject({
      videoKey: videoKeySchema(prefix),
      status: z.enum(VIDEO_STATUSES as [VideoStatus, ...VideoStatus[]]),
    }),
  });
}

/** The upload route's success body. */
export interface UploadAccepted {
  data: { videoKey: string; status: VideoStatus };
}

/** What the source-URL route takes: `{ sourceUrl }`. Which addresses pass is the route's own check. */
export const uploadFromUrlSchema = z.strictObject({ sourceUrl: z.string().min(1).max(2048) });

/** The source-URL route's body. */
export type UploadFromUrl = z.infer<typeof uploadFromUrlSchema>;

/** What the status read answers: `{ data: { videoKey, status, … } }`. */
export function videoStatusReadSchema(prefix: string) {
  return z.strictObject({
    data: z.discriminatedUnion('status', stateVariants({ videoKey: videoKeySchema(prefix) })),
  });
}

/** The status read's body. */
export interface VideoStatusRead {
  data: { videoKey: string } & VideoState;
}
