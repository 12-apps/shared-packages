/* eslint-disable test-flakiness/no-unmocked-fs --
   real clips from a real ffmpeg, in a temporary folder this file makes and removes. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createFfmpegTranscoder } from '../create-ffmpeg-transcoder';
import { causeOf } from '../probe';
import { FFMPEG_MISSING, ffmpeg } from './ffmpeg-fixtures';

const LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  maxSeconds: 60,
  outputMaxHeight: 1080,
  maxPerScope: 10,
};
const HOST = {
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
  timeoutMs: 60_000,
};

describe('causeOf', () => {
  it('names only what ffprobe was measured to print, and nothing else', () => {
    expect(causeOf('Picture size 7680x4320 exceeds specified max pixel count 9000000')).toBe(
      'resolution_too_high',
    );
    expect(causeOf("Codec (prores) not on whitelist 'h264,hevc,vp8'")).toBe('format_unsupported');
    expect(causeOf('moov atom not found')).toBeUndefined();
    expect(causeOf('')).toBeUndefined();
  });
});

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'video-upload-cause-'));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function clip(name: string, size: string, ...encode: string[]): Buffer {
  const path = join(folder, name);
  ffmpeg('-f', 'lavfi', '-i', `color=red:s=${size}:r=5:d=1`, ...encode, path);
  return readFileSync(path);
}

async function failureOf(original: Buffer, contentType: string) {
  return createFfmpegTranscoder(HOST).transcode({
    original,
    contentType,
    limits: LIMITS,
  });
}

describe.skipIf(FFMPEG_MISSING !== null)(
  'a conversion the converter refuses, with a real ffmpeg',
  { timeout: 60_000 },
  () => {
    it('says the resolution is too high for an 8K clip', async () => {
      const result = await failureOf(
        clip('8k.mp4', '7680x4320', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'),
        'video/mp4',
      );
      expect(result).toMatchObject({
        ok: false,
        reason: 'conversion_failed',
        cause: 'resolution_too_high',
      });
    });

    it('says the format is unsupported for ProRes and for MPEG-4 part 2', async () => {
      const prores = clip('pr.mov', '160x90', '-c:v', 'prores_ks');
      expect(await failureOf(prores, 'video/quicktime')).toMatchObject({
        ok: false,
        cause: 'format_unsupported',
      });
      const old = clip('m4.mp4', '160x90', '-c:v', 'mpeg4');
      expect(await failureOf(old, 'video/mp4')).toMatchObject({
        ok: false,
        cause: 'format_unsupported',
      });
    });

    it('gives no cause for a file that is only broken', async () => {
      const good = clip('ok.mp4', '160x90', '-c:v', 'libx264', '-pix_fmt', 'yuv420p');
      const result = await failureOf(good.subarray(0, 200), 'video/mp4');
      expect(result).toMatchObject({ ok: false, reason: 'conversion_failed' });
      expect(result).not.toHaveProperty('cause');
    });
  },
);
