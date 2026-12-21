import type { TranscodeInput, TranscodeResult, VideoTranscoder } from '../ports';

/** A transcoder that answers what a test told it to, and remembers what it was given. */
export interface FakeTranscoder extends VideoTranscoder {
  /** Every input so far, oldest first. */
  readonly calls: readonly TranscodeInput[];
}

/** A finished conversion, for a test that only cares that there was one. */
export const FAKE_CONVERSION: TranscodeResult = {
  ok: true,
  video: Uint8Array.of(1),
  poster: Uint8Array.of(2),
  durationSeconds: 12.5,
  width: 1920,
  height: 1080,
};

/**
 * A transcoder that runs no encoder. `result` is its answer; a function is called
 * for each input, and may throw.
 */
export function createFakeTranscoder(
  result: TranscodeResult | ((input: TranscodeInput) => TranscodeResult | Promise<TranscodeResult>),
): FakeTranscoder {
  const calls: TranscodeInput[] = [];
  return {
    calls,
    async transcode(input) {
      calls.push(input);
      return typeof result === 'function' ? result(input) : result;
    },
  };
}
