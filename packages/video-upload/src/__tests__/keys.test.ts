import { describe, expect, it } from 'vitest';

import {
  isLegalVideoKeyPrefix,
  mintVideoKeys,
  parseVideoKey,
  parseVideoKeyInScope,
  posterKeyOf,
  stagingKeyOf,
} from '../keys';

const UUID = '0b6c1f9e-3d2a-4c5b-8e7f-9a0b1c2d3e4f';

describe('mintVideoKeys', () => {
  it('mints the video and its poster under one uuid', () => {
    expect(mintVideoKeys({ prefix: 'videos', scope: 'tenant-1', uuid: UUID })).toEqual({
      videoKey: `videos/tenant-1/${UUID}/video.mp4`,
      posterKey: `videos/tenant-1/${UUID}/poster.webp`,
    });
  });

  it('mints a fresh uuid per call', () => {
    const a = mintVideoKeys({ prefix: 'videos', scope: 's' });
    const b = mintVideoKeys({ prefix: 'videos', scope: 's' });
    expect(a.videoKey).not.toBe(b.videoKey);
    expect(parseVideoKey(a.videoKey, 'videos')?.scope).toBe('s');
  });

  it('refuses an unsafe scope, prefix or uuid', () => {
    expect(() => mintVideoKeys({ prefix: 'videos', scope: '../other' })).toThrow(/scope/);
    expect(() => mintVideoKeys({ prefix: 'videos', scope: 'a/b' })).toThrow(/scope/);
    expect(() => mintVideoKeys({ prefix: '/videos', scope: 's' })).toThrow(/prefix/);
    expect(() => mintVideoKeys({ prefix: 'videos', scope: 's', uuid: 'not-a-uuid' })).toThrow(/uuid/);
  });
});

describe('parseVideoKey', () => {
  it('round-trips a minted key', () => {
    const { videoKey, posterKey } = mintVideoKeys({ prefix: 'media/videos', scope: 'abc_1', uuid: UUID });
    expect(parseVideoKey(videoKey, 'media/videos')).toEqual({
      prefix: 'media/videos',
      scope: 'abc_1',
      uuid: UUID,
      member: 'video',
    });
    expect(parseVideoKey(posterKey, 'media/videos')?.member).toBe('poster');
  });

  it('refuses a key of another prefix, and near misses', () => {
    const key = `videos/s/${UUID}/video.mp4`;
    expect(parseVideoKey(key, 'clips')).toBeNull();
    expect(parseVideoKey(`videos/x/s/${UUID}/video.mp4`, 'videos')).toBeNull();
    expect(parseVideoKey(`videos/s/${UUID}/video.MP4`, 'videos')).toBeNull();
    expect(parseVideoKey(`videos/s/${UUID}/video.mov`, 'videos')).toBeNull();
    expect(parseVideoKey(`videos/s/${UUID}.mp4`, 'videos')).toBeNull();
    expect(parseVideoKey(`videos/../${UUID}/video.mp4`, 'videos')).toBeNull();
    expect(parseVideoKey(`videos/s/${UUID.toUpperCase()}/video.mp4`, 'videos')).toBeNull();
    expect(parseVideoKey(key, '')).toBeNull();
  });
});

describe('parseVideoKeyInScope', () => {
  it('refuses a key of another scope by parse', () => {
    const { videoKey } = mintVideoKeys({ prefix: 'videos', scope: 'tenant-a', uuid: UUID });
    expect(parseVideoKeyInScope(videoKey, 'videos', 'tenant-b')).toBeNull();
    expect(parseVideoKeyInScope(videoKey, 'videos', 'tenant-a')?.uuid).toBe(UUID);
  });
});

describe('posterKeyOf', () => {
  it("names a video's poster, and nothing for a poster or a foreign key", () => {
    const { videoKey, posterKey } = mintVideoKeys({ prefix: 'videos', scope: 's', uuid: UUID });
    expect(posterKeyOf(videoKey, 'videos')).toBe(posterKey);
    expect(posterKeyOf(posterKey, 'videos')).toBeNull();
    expect(posterKeyOf('https://tracker.example/v.mp4', 'videos')).toBeNull();
  });
});

describe('stagingKeyOf', () => {
  it("sits beside the video, and no parser takes it for one of the video's keys", () => {
    const { videoKey, posterKey } = mintVideoKeys({ prefix: 'videos', scope: 's', uuid: UUID });
    const staging = stagingKeyOf(videoKey, 'videos');
    expect(staging).toBe(`videos/s/${UUID}/original`);
    expect(parseVideoKey(staging ?? '', 'videos')).toBeNull();
    expect(stagingKeyOf(posterKey, 'videos')).toBeNull();
  });
});

describe('segment rules', () => {
  it('match the storage grammar: no dot, slash or space inside a segment', () => {
    const keyOf = (scope: string): string => `videos/${scope}/${UUID}/video.mp4`;
    expect(parseVideoKey(keyOf('tenant_1-x'), 'videos')?.scope).toBe('tenant_1-x');
    for (const scope of ['a'.repeat(65), 'a.b', 'a b', '']) {
      expect(parseVideoKey(keyOf(scope), 'videos')).toBeNull();
      expect(() => mintVideoKeys({ prefix: 'videos', scope })).toThrow(/scope/);
    }
    expect(isLegalVideoKeyPrefix('media/videos')).toBe(true);
    expect(isLegalVideoKeyPrefix('media//videos')).toBe(false);
    expect(isLegalVideoKeyPrefix('videos/')).toBe(false);
  });
});
