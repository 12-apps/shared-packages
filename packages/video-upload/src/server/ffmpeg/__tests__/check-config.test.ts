import { describe, expect, it } from 'vitest';

import { VideoUploadConfigError } from '../../../limits';
import { createFfmpegTranscoder } from '../create-ffmpeg-transcoder';

const HOST = { ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe', timeoutMs: 60_000 };

describe('a binary path that starts with "-"', () => {
  it.each([
    ['ffmpegPath', { ffmpegPath: '-version' }],
    ['ffprobePath', { ffprobePath: '-h' }],
    ['ffmpegPath with a long option', { ffmpegPath: '--help' }],
  ])('is refused as a config error: %s', (_name, wrong) => {
    expect(() => createFfmpegTranscoder({ ...HOST, ...wrong })).toThrow(VideoUploadConfigError);
    expect(() => createFfmpegTranscoder({ ...HOST, ...wrong })).toThrow(/must not start with "-"/);
  });

  it('still takes a path that merely contains a dash', () => {
    expect(() => createFfmpegTranscoder({ ...HOST, ffmpegPath: '/opt/ffmpeg-8/bin/ffmpeg' })).not.toThrow(
      /must not start/,
    );
  });
});
