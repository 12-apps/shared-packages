import { describe, expect, it } from 'vitest';

import { VIDEO_UPLOAD_PATHS, videoStatusPath } from '../paths';

describe('videoStatusPath', () => {
  it('carries the whole key as one path segment', () => {
    const key = 'videos/s/0b6c1f9e-3d2a-4c5b-8e7f-9a0b1c2d3e4f/video.mp4';
    const statusPath = videoStatusPath(key);
    expect(statusPath.split('/')).toHaveLength(VIDEO_UPLOAD_PATHS.status.split('/').length);
    expect(decodeURIComponent(statusPath)).toBe(`/uploads/video/${key}/status`);
  });
});
