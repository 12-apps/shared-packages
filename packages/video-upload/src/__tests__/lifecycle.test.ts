import { describe, expect, it } from 'vitest';

import { mintVideoKeys } from '../keys';
import { uploadAcceptedSchema, videoStateSchema, videoStatusReadSchema } from '../lifecycle';

const UUID = '0b6c1f9e-3d2a-4c5b-8e7f-9a0b1c2d3e4f';
/** Built per case: the flakiness lane refuses shared test-scope bindings. */
function keys() {
  return mintVideoKeys({ prefix: 'videos', scope: 's', uuid: UUID });
}

describe('videoStateSchema', () => {
  it('accepts each status with exactly what it carries', () => {
    expect(videoStateSchema.safeParse({ status: 'processing' }).success).toBe(true);
    expect(
      videoStateSchema.safeParse({ status: 'ready', durationSeconds: 12.5, width: 1920, height: 1080 }).success,
    ).toBe(true);
    expect(videoStateSchema.safeParse({ status: 'failed', reason: 'conversion_failed' }).success).toBe(true);
  });

  it('refuses a ready video without dimensions, and a failure without a reason', () => {
    expect(videoStateSchema.safeParse({ status: 'ready', durationSeconds: 12 }).success).toBe(false);
    expect(videoStateSchema.safeParse({ status: 'ready', durationSeconds: 12, width: 0, height: 1080 }).success).toBe(
      false,
    );
    expect(videoStateSchema.safeParse({ status: 'failed' }).success).toBe(false);
  });

  it('refuses a refusal that is not a failure reason, and extra fields', () => {
    // `too_large` is answered at upload time, so no stored video ends in it.
    expect(videoStateSchema.safeParse({ status: 'failed', reason: 'too_large' }).success).toBe(false);
    expect(videoStateSchema.safeParse({ status: 'processing', width: 1 }).success).toBe(false);
  });
});

describe('uploadAcceptedSchema', () => {
  it('reads { data: { videoKey, status } }', () => {
    const { videoKey } = keys();
    const schema = uploadAcceptedSchema('videos');
    expect(schema.parse({ data: { videoKey, status: 'processing' } })).toEqual({
      data: { videoKey, status: 'processing' },
    });
  });

  it('refuses a poster key, a foreign key and an unknown status', () => {
    const { videoKey, posterKey } = keys();
    const schema = uploadAcceptedSchema('videos');
    expect(schema.safeParse({ data: { videoKey: posterKey, status: 'processing' } }).success).toBe(false);
    expect(schema.safeParse({ data: { videoKey: 'https://x.example/v.mp4', status: 'processing' } }).success).toBe(
      false,
    );
    expect(schema.safeParse({ data: { videoKey, status: 'queued' } }).success).toBe(false);
  });
});

describe('videoStatusReadSchema', () => {
  it('reads each state beside its key', () => {
    const { videoKey } = keys();
    const schema = videoStatusReadSchema('videos');
    const ready = { data: { videoKey, status: 'ready', durationSeconds: 30, width: 1080, height: 1920 } };
    expect(schema.parse(ready)).toEqual(ready);
    expect(schema.safeParse({ data: { videoKey, status: 'failed', reason: 'too_long' } }).success).toBe(true);
    expect(schema.safeParse({ data: { status: 'processing' } }).success).toBe(false);
  });
});
