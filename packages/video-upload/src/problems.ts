/**
 * Why a video upload was refused or failed, the HTTP status that describes it,
 * and the sentence the person uploading reads.
 *
 * One table for all of it, because the same refusal reaches a person through
 * more than one entrance (the upload route, the status read of a conversion
 * that failed later, an agent relaying either), and two tables would let them
 * say two different things about one file.
 *
 * The sentences are the host's to choose: this package ships a pt-BR and an
 * en-US pack (`./pt-BR`, `./en-US`), each a NAMED factory a host passes by
 * hand, never a default.
 */

/** Everything a video upload can be refused for, or fail with. */
export type VideoUploadProblem =
  /** The bytes are not one of the accepted containers, whatever was declared. */
  | 'not_a_video'
  /** Over the host's `maxBytes`. */
  | 'too_large'
  /** Longer than the host's `maxSeconds`, read from the converted file. */
  | 'too_long'
  /** The scope already holds the host's `maxPerScope` videos. */
  | 'too_many_videos'
  /** The conversion could not decode or encode the file. */
  | 'conversion_failed'
  /** The uploaded file could not be read back from storage for the conversion. */
  | 'source_unreachable';

/** The problems a video that was ACCEPTED can still end in, once processed. */
export type VideoFailureReason = Extract<
  VideoUploadProblem,
  'too_long' | 'conversion_failed' | 'source_unreachable'
>;

/** Every problem, as a list (for schemas and exhaustive tests). */
export const VIDEO_UPLOAD_PROBLEMS: readonly VideoUploadProblem[] = [
  'not_a_video',
  'too_large',
  'too_long',
  'too_many_videos',
  'conversion_failed',
  'source_unreachable',
];

/** Every failure reason, as a list. */
export const VIDEO_FAILURE_REASONS: readonly VideoFailureReason[] = [
  'too_long',
  'conversion_failed',
  'source_unreachable',
];

/** The HTTP status each problem answers with. */
export const VIDEO_UPLOAD_PROBLEM_STATUS: Readonly<Record<VideoUploadProblem, number>> = {
  not_a_video: 415,
  too_large: 413,
  too_long: 422,
  too_many_videos: 409,
  conversion_failed: 422,
  // Ours, not the caller's: the object store did not answer.
  source_unreachable: 502,
};

/** The sentence each problem is stated in. */
export type VideoUploadMessages = Readonly<Record<VideoUploadProblem, string>>;

/** The values a sentence may need, so it never names a stale limit. */
export interface VideoUploadMessageContext {
  /** The host's `maxBytes`. */
  maxBytes: number;
  /** The host's `maxSeconds`. */
  maxSeconds: number;
  /** The host's `maxPerScope`. */
  maxPerScope: number;
}

/** A pack: the host's limits in, the finished sentences out. */
export type VideoUploadMessagePack = (context: VideoUploadMessageContext) => VideoUploadMessages;

/** A refusal, carrying its problem, its status and its finished sentence. */
export class VideoUploadProblemError extends Error {
  readonly problem: VideoUploadProblem;
  readonly status: number;

  constructor(problem: VideoUploadProblem, message: string) {
    super(message);
    this.name = 'VideoUploadProblemError';
    this.problem = problem;
    this.status = VIDEO_UPLOAD_PROBLEM_STATUS[problem];
  }
}

/** Is `error` one of this package's refusals? */
export function isVideoUploadProblem(error: unknown): error is VideoUploadProblemError {
  return error instanceof VideoUploadProblemError;
}

/** `50` for 50 MiB, `1.5` for 1.5 MiB: the number a size sentence prints. */
export function megabytesOf(bytes: number): number {
  return Math.round((bytes / 1024 / 1024) * 10) / 10;
}
