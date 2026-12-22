import { sniffVideo, type SniffedVideo } from './formats';
import {
  isLegalVideoKeyPrefix,
  mintVideoKeys,
  parseVideoKeyInScope,
  posterKeyOf,
  stagingKeyOf,
  type MintedVideoKeys,
  type VideoKey,
} from './keys';
import {
  uploadAcceptedSchema,
  uploadFromUrlSchema,
  videoKeySchema,
  videoStateSchema,
  videoStatusReadSchema,
} from './lifecycle';
import { VideoUploadConfigError, defineVideoLimits, type VideoLimits } from './limits';
import type { VideoUploadProblem } from './problems';

/**
 * The isomorphic core, bound to ONE host's config: the object the server half
 * and the browser half are both built from, so they cannot disagree about what
 * an upload is, how big it may be or what its key looks like.
 */

/** What a host states to use the core. Nothing here has a default. */
export interface VideoUploadCoreConfig {
  /** Every limit, required: see {@link VideoLimits}. */
  limits: VideoLimits;
  /** The keys' leading segment(s), such as `videos`. */
  keyPrefix: string;
}

/** An upload's first answer: accepted with what it is, or refused with why. */
export type VideoUploadCheck =
  | { ok: true; video: SniffedVideo }
  | { ok: false; problem: VideoUploadProblem };

/** What an upload looks like before it is stored. */
export interface VideoUploadCandidate {
  /** The file's leading bytes (at least `VIDEO_SNIFF_BYTES` of them, or all of a shorter file). */
  head: Uint8Array;
  /** The file's whole size, in bytes. */
  byteLength: number;
}

function buildSchemas(prefix: string) {
  return {
    videoKey: videoKeySchema(prefix),
    state: videoStateSchema,
    uploadAccepted: uploadAcceptedSchema(prefix),
    uploadFromUrl: uploadFromUrlSchema,
    statusRead: videoStatusReadSchema(prefix),
  };
}

/** The core, bound to the host's config. */
export interface VideoUploadCore {
  /** The limits the core enforces, frozen: what a tool schema advertises. */
  readonly limits: Readonly<VideoLimits>;
  readonly keyPrefix: string;
  /** The size and format check, reading the bytes and never the declared type. */
  checkUpload(candidate: VideoUploadCandidate): VideoUploadCheck;
  /** `too_long` past `maxSeconds`, else `null`. */
  checkDuration(durationSeconds: number): 'too_long' | null;
  /** `too_many_videos` once the scope holds `maxPerScope`, else `null`. */
  checkCount(videosInScope: number): 'too_many_videos' | null;
  /** Fresh keys for a new video of `scope`. */
  mintKeys(scope: string): MintedVideoKeys;
  /** Parse `key`, refusing (`null`) one that is not `scope`'s. */
  parseKey(key: string, scope: string): VideoKey | null;
  /** The poster's key for a video key, or `null`. */
  posterKeyOf(videoKey: string): string | null;
  /** Where a video's original waits for its conversion, or `null`. The server's own. */
  stagingKeyOf(videoKey: string): string | null;
  /** The wire schemas, bound to this prefix. */
  readonly schemas: ReturnType<typeof buildSchemas>;
}

/**
 * Bind the core to a host's config. Throws {@link VideoUploadConfigError} on a
 * limit that is not a positive integer or a prefix the key grammar refuses.
 */
export function createVideoUploadCore(config: VideoUploadCoreConfig): VideoUploadCore {
  const limits = defineVideoLimits(config.limits);
  const prefix = config.keyPrefix;
  if (typeof prefix !== 'string' || !isLegalVideoKeyPrefix(prefix)) {
    throw new VideoUploadConfigError(
      `keyPrefix must be letters, digits, _ or - segments joined by /, got ${String(prefix)}.`,
    );
  }
  return {
    limits,
    keyPrefix: prefix,
    checkUpload({ head, byteLength }) {
      if (!(byteLength <= limits.maxBytes)) return { ok: false, problem: 'too_large' };
      const video = byteLength > 0 ? sniffVideo(head) : null;
      return video ? { ok: true, video } : { ok: false, problem: 'not_a_video' };
    },
    // Whole seconds, as a person reads the clock: a 60 s clip re-encoded to
    // AAC comes out at 60.02-60.07 s and must still pass a 60 s limit. A NaN
    // or infinite reading (a probe that read nothing) refuses.
    checkDuration: (durationSeconds) =>
      Number.isFinite(durationSeconds) && Math.floor(durationSeconds) <= limits.maxSeconds ? null : 'too_long',
    checkCount: (videosInScope) => (videosInScope < limits.maxPerScope ? null : 'too_many_videos'),
    mintKeys: (scope) => mintVideoKeys({ prefix, scope }),
    parseKey: (key, scope) => parseVideoKeyInScope(key, prefix, scope),
    posterKeyOf: (videoKey) => posterKeyOf(videoKey, prefix),
    stagingKeyOf: (videoKey) => stagingKeyOf(videoKey, prefix),
    schemas: buildSchemas(prefix),
  };
}
