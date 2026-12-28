/**
 * The limits a video upload is held to, and the one rule about them: the HOST
 * states every one. There is no default in this package.
 *
 * A default ceiling is the number nobody chose. It reads as finished to the
 * next host, its tool schemas advertise it, and the first time it is wrong for
 * that host is a refused upload in production. So every limit is a required
 * field, checked for type at compile time and for sense at construction.
 */

/** Every limit a host must state. */
export interface VideoLimits {
  /** The largest file accepted, in bytes. `50 * 1024 * 1024` is 50 MB. */
  maxBytes: number;
  /** The longest video accepted, in seconds, read from the converted file. */
  maxSeconds: number;
  /** The height the conversion scales down to, in pixels (`1080`). */
  outputMaxHeight: number;
  /** How many videos one scope (one tenant) may hold at once. */
  maxPerScope: number;
}

/** A config value that cannot be a limit — thrown at construction, never later. */
export class VideoUploadConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VideoUploadConfigError';
  }
}

const LIMIT_NAMES = ['maxBytes', 'maxSeconds', 'outputMaxHeight', 'maxPerScope'] as const;

/**
 * Check `limits` and hand back a frozen copy.
 *
 * Each value must be a positive integer. A host that reads its limits from the
 * environment gets `NaN` for a missing variable, and `NaN` compares false with
 * everything, so an unchecked `NaN` cap is a cap that refuses nothing.
 */
export function defineVideoLimits(limits: VideoLimits): Readonly<VideoLimits> {
  for (const name of LIMIT_NAMES) {
    const value: unknown = (limits as Partial<VideoLimits> | undefined)?.[name];
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      throw new VideoUploadConfigError(
        `${name} must be a positive integer, got ${String(value)}. The host states every limit; none defaults.`,
      );
    }
  }
  return Object.freeze({
    maxBytes: limits.maxBytes,
    maxSeconds: limits.maxSeconds,
    outputMaxHeight: limits.outputMaxHeight,
    maxPerScope: limits.maxPerScope,
  });
}

/**
 * Is a reading of `seconds` past `maxSeconds`? In whole seconds, as a person reads
 * the clock: a 60 s clip re-encoded to AAC comes out at 60.02-60.07 s and must
 * still pass a 60 s limit. A NaN or infinite reading counts as past it.
 */
export function isTooLong(seconds: number, maxSeconds: number): boolean {
  return !(Number.isFinite(seconds) && Math.floor(seconds) <= maxSeconds);
}
