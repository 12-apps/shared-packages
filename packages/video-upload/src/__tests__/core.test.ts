import { describe, expect, it } from 'vitest';

import { createVideoUploadCore } from '../core';
import { VideoUploadConfigError, defineVideoLimits, type VideoLimits } from '../limits';

import { MOV_HEVC, MP4_H264, PNG, WEBM, ZIP } from './fixtures';

const MB = 1024 * 1024;

function limits(overrides: Partial<VideoLimits> = {}): VideoLimits {
  return { maxBytes: 50 * MB, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 10, ...overrides };
}

function core(overrides: Partial<VideoLimits> = {}) {
  return createVideoUploadCore({ limits: limits(overrides), keyPrefix: 'videos' });
}

describe('no limit has a default', () => {
  it('is a type error to leave maxBytes or maxSeconds out', () => {
    // The two lines below are the acceptance: `tsc` (check-types) fails if
    // either compiles. At runtime they throw, for a host without types.
    expect(() =>
      // @ts-expect-error maxBytes is required
      createVideoUploadCore({ limits: { maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 10 }, keyPrefix: 'v' }),
    ).toThrow(VideoUploadConfigError);
    expect(() =>
      // @ts-expect-error maxSeconds is required
      createVideoUploadCore({ limits: { maxBytes: MB, outputMaxHeight: 1080, maxPerScope: 10 }, keyPrefix: 'v' }),
    ).toThrow(/maxSeconds/);
    // @ts-expect-error limits are required
    expect(() => createVideoUploadCore({ keyPrefix: 'v' })).toThrow(VideoUploadConfigError);
  });

  it('refuses a limit that is not a positive integer', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1.5]) {
      expect(() => defineVideoLimits(limits({ maxBytes: bad }))).toThrow(/maxBytes/);
    }
    expect(() => defineVideoLimits(limits({ outputMaxHeight: 0 }))).toThrow(/outputMaxHeight/);
    expect(() => defineVideoLimits(limits({ maxPerScope: -3 }))).toThrow(/maxPerScope/);
  });

  it('refuses a prefix the key grammar refuses', () => {
    expect(() => createVideoUploadCore({ limits: limits(), keyPrefix: '../x' })).toThrow(/keyPrefix/);
    // @ts-expect-error keyPrefix is required
    expect(() => createVideoUploadCore({ limits: limits() })).toThrow(/keyPrefix/);
  });

  it('echoes the limits it enforces, frozen', () => {
    const bound = core();
    expect(bound.limits).toEqual(limits());
    expect(Object.isFrozen(bound.limits)).toBe(true);
  });
});

describe('checkUpload', () => {
  it('accepts an MP4, a HEVC MOV and a WebM', () => {
    const bound = core();
    expect(bound.checkUpload({ head: MP4_H264, byteLength: 10 * MB })).toMatchObject({ ok: true, video: { container: 'mp4' } });
    expect(bound.checkUpload({ head: MOV_HEVC, byteLength: 10 * MB })).toMatchObject({ ok: true, video: { container: 'mov' } });
    expect(bound.checkUpload({ head: WEBM, byteLength: 10 * MB })).toMatchObject({ ok: true, video: { container: 'webm' } });
  });

  it('refuses a PNG, a ZIP and PNG bytes sent as clip.png with video/mp4 as not a video', () => {
    // The candidate carries no declared type or name on purpose: an MP4
    // renamed `.png` and declared `video/mp4` is judged by its PNG bytes alone.
    const bound = core();
    expect(bound.checkUpload({ head: PNG, byteLength: 2048 })).toEqual({ ok: false, problem: 'not_a_video' });
    expect(bound.checkUpload({ head: ZIP, byteLength: 2048 })).toEqual({ ok: false, problem: 'not_a_video' });
  });

  it('refuses an empty file as not a video', () => {
    expect(core().checkUpload({ head: MP4_H264, byteLength: 0 })).toEqual({ ok: false, problem: 'not_a_video' });
  });

  it('holds the size cap at the byte, before reading the format', () => {
    const bound = core({ maxBytes: 1000 });
    expect(bound.checkUpload({ head: MP4_H264, byteLength: 1000 }).ok).toBe(true);
    expect(bound.checkUpload({ head: MP4_H264, byteLength: 1001 })).toEqual({ ok: false, problem: 'too_large' });
    expect(bound.checkUpload({ head: PNG, byteLength: 1001 })).toEqual({ ok: false, problem: 'too_large' });
  });
});

describe('checkDuration and checkCount', () => {
  it('passes at the limit and refuses past it', () => {
    const bound = core();
    expect(bound.checkDuration(60)).toBeNull();
    // Whole seconds: the encoder's padding past 60 s still reads as 1:00.
    expect(bound.checkDuration(60.04)).toBeNull();
    expect(bound.checkDuration(60.99)).toBeNull();
    expect(bound.checkDuration(61)).toBe('too_long');
    expect(bound.checkCount(9)).toBeNull();
    expect(bound.checkCount(10)).toBe('too_many_videos');
  });

  it('refuses a reading that is not a number', () => {
    const bound = core();
    expect(bound.checkDuration(Number.NaN)).toBe('too_long');
    expect(bound.checkDuration(Number.POSITIVE_INFINITY)).toBe('too_long');
    expect(bound.checkCount(Number.NaN)).toBe('too_many_videos');
  });
});

describe('keys bound to the prefix', () => {
  it('mints, parses in scope and refuses another scope', () => {
    const bound = core();
    const { videoKey, posterKey } = bound.mintKeys('tenant-a');
    expect(bound.parseKey(videoKey, 'tenant-a')?.member).toBe('video');
    expect(bound.parseKey(videoKey, 'tenant-b')).toBeNull();
    expect(bound.posterKeyOf(videoKey)).toBe(posterKey);
    expect(bound.schemas.videoKey.safeParse(videoKey).success).toBe(true);
    expect(bound.schemas.videoKey.safeParse(posterKey).success).toBe(false);
  });
});
