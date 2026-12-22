import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { VIDEO_CONTENT_TYPES } from '../../formats';
import { VideoUploadConfigError, isTooLong } from '../../limits';
import type { TranscodeInput, TranscodeResult, VideoTranscoder } from '../ports';
import { ffmpegInput, type Demuxer, type VideoFile } from './input-arguments';
import { outputSize } from './output-size';
import { probeVideo, type ProbedVideo } from './probe';
import { ConversionError, checkMemoryLimit, runProcess, startDeadline, type Deadline } from './run-process';

/**
 * The conversion, by the host's own ffmpeg: H.264 in an MP4 that any TV plays, and
 * a WebP poster taken from it.
 *
 * The length is checked twice. A file that states one over the limit is refused
 * before anything is converted. One that states none (a browser's recording), or
 * lies, is converted for at most two seconds past the limit, and the RESULT is
 * measured: nothing longer than the limit can come out.
 */

/** What the host states. Nothing here has a default. */
export interface FfmpegTranscoderConfig {
  /** The ffmpeg to run: a path, or a name on the `PATH`. It needs libx264 and libwebp. */
  ffmpegPath: string;
  /** The ffprobe of the same build. */
  ffprobePath: string;
  /** How long one video may take from first probe to poster, in milliseconds. Then it is killed. */
  timeoutMs: number;
}

/** The longest delay a timer takes; a longer one would fire at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const DEMUXERS: Readonly<Record<string, Demuxer>> = {
  [VIDEO_CONTENT_TYPES.mp4]: 'mov',
  [VIDEO_CONTENT_TYPES.mov]: 'mov',
  [VIDEO_CONTENT_TYPES.webm]: 'matroska',
  [VIDEO_CONTENT_TYPES.matroska]: 'matroska',
};

const QUIET = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y'];

/**
 * How the picture is encoded. At most 60 frames and 6 Mbit a second, which TV decoders
 * take. Four threads on any host, so the memory does not grow with its cores.
 */
const H264 = [
  ...['-c:v', 'libx264', '-profile:v', 'high', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'],
  ...['-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-fpsmax', '60', '-threads', '4'],
];

/**
 * One stream, the picture: no sound, which a TV that is always muted never plays, and
 * no subtitles. No chapters or metadata either (a phone writes where it was).
 */
const PICTURE_ONLY = ['-map', '0:V:0', '-map_metadata', '-1', '-map_chapters', '-1'];

/** One conversion: the host's config, its working folder and its time limit. */
interface Run extends FfmpegTranscoderConfig {
  folder: string;
  deadline: Deadline;
}

function checkConfig({ ffmpegPath, ffprobePath, timeoutMs }: FfmpegTranscoderConfig): void {
  for (const [name, path] of Object.entries({ ffmpegPath, ffprobePath })) {
    if (typeof path !== 'string' || path === '') {
      throw new VideoUploadConfigError(`${name} must name a binary, got ${String(path)}.`);
    }
    // A path that starts with "-" would be read as an option by the shell that starts it.
    if (path.startsWith('-')) {
      throw new VideoUploadConfigError(`${name} must not start with "-", got ${path}.`);
    }
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new VideoUploadConfigError(
      `timeoutMs must be a positive integer up to ${MAX_TIMEOUT_MS}, got ${String(timeoutMs)}.`,
    );
  }
}

/** Write the MP4. ffmpeg turns the picture by its rotation flag before the filters run. */
async function writeVideo(
  run: Run,
  original: VideoFile,
  source: ProbedVideo,
  limits: TranscodeInput['limits'],
): Promise<string> {
  const path = join(run.folder, 'video.mp4');
  const { width, height } = outputSize(source, limits.outputMaxHeight);
  await runProcess(
    run.ffmpegPath,
    [
      ...QUIET,
      ...ffmpegInput(original),
      ...PICTURE_ONLY,
      ...['-t', String(limits.maxSeconds + 2), '-vf', `scale=${width}:${height},setsar=1`],
      ...H264,
      ...['-movflags', '+faststart', '-f', 'mp4', path],
    ],
    run.deadline,
  );
  return path;
}

async function hasBytes(path: string): Promise<boolean> {
  const found = await stat(path).catch(() => null);
  return found !== null && found.size > 0;
}

/**
 * The poster, from the converted video, so it is turned and scaled the same: the
 * frame at 1 s, or the first one of a video with no frame there.
 */
async function writePoster(run: Run, video: string): Promise<string> {
  const path = join(run.folder, 'poster.webp');
  for (const second of ['1', '0']) {
    await runProcess(
      run.ffmpegPath,
      [
        ...QUIET,
        ...['-ss', second, ...ffmpegInput({ path: video, demuxer: 'mov' }), '-frames:v', '1'],
        ...['-c:v', 'libwebp', '-quality', '80', '-threads', '1', '-f', 'image2', '-update', '1', path],
      ],
      run.deadline,
    );
    if (await hasBytes(path)) return path;
  }
  throw new ConversionError('ffmpeg wrote no poster');
}

async function convert(run: Run, input: TranscodeInput): Promise<TranscodeResult> {
  const { limits } = input;
  const demuxer = DEMUXERS[input.contentType];
  if (!demuxer) throw new ConversionError(`no demuxer for ${input.contentType}`);
  const original = { path: join(run.folder, 'original'), demuxer };
  await writeFile(original.path, input.original);
  const source = await probeVideo(run.ffprobePath, original, run.deadline);
  if (source.durationSeconds !== null && isTooLong(source.durationSeconds, limits.maxSeconds)) {
    return { ok: false, reason: 'too_long' };
  }
  const video = await writeVideo(run, original, source, limits).catch((error: unknown) => {
    if (!(error instanceof ConversionError)) throw error;
    const { codec, container, width, height } = source;
    throw new ConversionError(
      `${codec} ${width}x${height} in ${container}: ${error.message}`,
      error.failureCause,
    );
  });
  const result = await probeVideo(run.ffprobePath, { path: video, demuxer: 'mov' }, run.deadline);
  if (result.durationSeconds === null) throw new ConversionError('the converted video has no length');
  if (isTooLong(result.durationSeconds, limits.maxSeconds)) return { ok: false, reason: 'too_long' };
  const poster = await writePoster(run, video);
  return {
    ok: true,
    video: await readFile(video),
    poster: await readFile(poster),
    durationSeconds: result.durationSeconds,
    width: result.width,
    height: result.height,
  };
}

/**
 * A {@link VideoTranscoder} over the host's ffmpeg. Throws {@link VideoUploadConfigError}
 * on a path or a timeout it cannot use, and on a host where the memory of ffmpeg cannot be
 * limited. A file it cannot convert answers
 * `conversion_failed`, with what ffmpeg printed in `detail`, for the log.
 */
export function createFfmpegTranscoder(config: FfmpegTranscoderConfig): VideoTranscoder {
  checkConfig(config);
  checkMemoryLimit();
  const { ffmpegPath, ffprobePath, timeoutMs } = config;
  return {
    async transcode(input) {
      const deadline = startDeadline(timeoutMs);
      const folder = await mkdtemp(join(tmpdir(), 'video-upload-'));
      try {
        return await convert({ ffmpegPath, ffprobePath, timeoutMs, folder, deadline }, input);
      } catch (error) {
        if (!(error instanceof ConversionError)) throw error;
        const cause = error.failureCause;
        return { ok: false, reason: 'conversion_failed', detail: error.message, ...(cause && { cause }) };
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    },
  };
}
