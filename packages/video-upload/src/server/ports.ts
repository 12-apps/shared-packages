import type {
  DownloadableStorageDriver,
  StorageActor,
  StorageReferenceProbe,
} from '@12-apps/storage/server';

import type { VideoState } from '../lifecycle';
import type { VideoLimits } from '../limits';
import type {
  VideoFailureCause,
  VideoFailureReason,
  VideoUploadMessageContext,
  VideoUploadMessages,
} from '../problems';

/**
 * Everything the server half asks of its host. Every field of
 * {@link ApiVideoUploadConfig} is required: the package reads no environment,
 * keeps no state and owns no table, so whatever is not stated here would be a
 * decision taken for the host without telling it.
 */

/** A video as the host's table holds it. */
export interface VideoRecord {
  /** Unique: one row per key. */
  videoKey: string;
  /** The tenant the video belongs to. */
  scope: string;
  /** The original's media type, read from its bytes. */
  contentType: string;
  /** The original's size: the bytes received, never the size a client declared. */
  byteLength: number;
  state: VideoState;
}

/** How a conversion ended. */
export type VideoSettlement = Exclude<VideoState, { status: 'processing' }>;

/**
 * The host's rows. Three of these methods decide races, so they must be atomic in
 * the host's database, not a read followed by a write:
 *
 *   - {@link create} counts and inserts under one lock per scope. With a plain
 *     count then insert, two uploads arriving together at `maxPerScope - 1`
 *     would both pass;
 *   - {@link update} writes only a row still in `processing`
 *     (`UPDATE … WHERE video_key = $1 AND status = 'processing'`), and answers
 *     whether it did. A job delivered twice, or one overtaken by the sweep,
 *     then settles its video once;
 *   - a `failed` state may carry a `cause` (why a `conversion_failed` failed). Store it
 *     beside `reason` to give the person the exact sentence. A host that does not
 *     store it loses only that: the failure and its generic sentence stay;
 *   - {@link retire} is one statement too, and unconditional: it is what stops a
 *     running job from settling a video that is being deleted.
 */
export interface VideoRecords {
  /**
   * Insert a row in state `processing`, unless its scope already holds
   * `maxPerScope` active ones: then insert nothing and answer `scope_full`.
   */
  create(
    record: Omit<VideoRecord, 'state'>,
    limit: { maxPerScope: number },
  ): Promise<'created' | 'scope_full'>;
  get(videoKey: string): Promise<VideoRecord | null>;
  /** Settle a row still in `processing`. `false`: it was not, or it is gone. */
  update(videoKey: string, state: VideoSettlement): Promise<boolean>;
  /** The scope's rows in `processing` or `ready`. A `failed` one does not count. */
  countActive(scope: string): Promise<number>;
  /** Every row created before `before`, whatever its state. */
  listStale(before: Date): Promise<readonly VideoRecord[]>;
  /**
   * Turn the row `failed` (`conversion_failed`) whatever its state, because the video
   * is about to be deleted: from here no job can settle it, and it no longer counts.
   * One already `failed`, or gone, is success.
   */
  retire(videoKey: string): Promise<void>;
  /** Delete the row. One already gone is success. */
  remove(videoKey: string): Promise<void>;
}

/** The job the host queues: its handler calls `processVideo(videoKey)`. */
export interface VideoJob {
  videoKey: string;
}

/**
 * Queue the conversion. `enqueued: false` and a throw mean the same thing: the
 * upload is refused and its bytes are removed.
 */
export type EnqueueVideoJob = (job: VideoJob) => Promise<{ enqueued: boolean }>;

/** What a conversion starts from. */
export interface TranscodeInput {
  /** The original, exactly as it was uploaded. */
  original: Uint8Array;
  /** Its media type, read from its bytes. */
  contentType: string;
  /** The host's limits: `maxSeconds` to refuse by, `outputMaxHeight` to scale to. */
  limits: Readonly<VideoLimits>;
}

/** What a conversion ends in. */
export type TranscodeResult =
  | {
      ok: true;
      /** The MP4 that plays. */
      video: Uint8Array;
      /** The WebP shown before it plays. */
      poster: Uint8Array;
      /** The converted file's own numbers. */
      durationSeconds: number;
      width: number;
      height: number;
    }
  | {
      ok: false;
      reason: Extract<VideoFailureReason, 'too_long' | 'conversion_failed'>;
      /** Why a `conversion_failed` one failed, when the converter said so in words it recognises. */
      cause?: VideoFailureCause;
      /** For the host's log (an encoder's stderr), never shown to a person. */
      detail?: string;
    };

/** The conversion. A throw is a `conversion_failed`. */
export interface VideoTranscoder {
  transcode(input: TranscodeInput): Promise<TranscodeResult>;
}

/** One GET of a source URL. It follows no redirect. */
export type VideoSourceFetch = (url: URL, init: { signal: AbortSignal }) => Promise<Response>;

/** What a logged failure was about. */
export interface VideoUploadLogContext {
  videoKey?: string;
  scope?: string;
  error: unknown;
}

/** Where every unexpected failure goes. */
export interface VideoUploadLogger {
  error(message: string, context: VideoUploadLogContext): void;
}

/** The host's answers. */
export interface ApiVideoUploadConfig {
  /** Where the bytes live. The conversion reads the original back, so it must `download`. */
  driver: DownloadableStorageDriver;
  /** Every limit: see {@link VideoLimits}. */
  limits: VideoLimits;
  /** The keys' leading segment(s), such as `videos`. */
  keyPrefix: string;
  records: VideoRecords;
  enqueue: EnqueueVideoJob;
  transcoder: VideoTranscoder;
  /**
   * Wrap the fetch that reads a source URL, to record the call. The argument is
   * the package's own, which cannot dial a private address: call it, and return
   * its response or its error as they came. A host that records nothing passes
   * `(guarded) => guarded`.
   */
  fetch: (guarded: VideoSourceFetch) => VideoSourceFetch;
  /** How long a source URL has to deliver the whole file, in milliseconds. */
  sourceTimeoutMs: number;
  /** What may still need a stored video: asked before one is deleted. */
  references: readonly StorageReferenceProbe[];
  /** The sentences, worded per request: a pack, or a function choosing one by `locale`. */
  messages: (context: VideoUploadMessageContext & { locale?: string }) => VideoUploadMessages;
  /** Called once per video, when it turns `ready` or `failed`. */
  onSettled: (videoKey: string, result: VideoSettlement) => Promise<void> | void;
  logger: VideoUploadLogger;
}

/** Who is calling, resolved by the host: `@12-apps/storage`'s own actor. */
export type VideoUploadActor = StorageActor;
