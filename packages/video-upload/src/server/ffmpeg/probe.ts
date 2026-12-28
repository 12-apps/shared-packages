import { z } from 'zod';

import { ffprobeInput, type VideoFile } from './input-arguments';
import type { SourcePicture } from './output-size';
import type { VideoFailureCause } from '../../problems';
import { ConversionError, runProcess, type Deadline } from './run-process';

/** What ffprobe reads from a file. */
export interface ProbedVideo extends SourcePicture {
  container: string;
  codec: string;
  /** The length the file states, or `null` when it states none that is readable. */
  durationSeconds: number | null;
}

const probeSchema = z.object({
  streams: z
    .array(
      z.object({
        codec_name: z.string().default('unknown'),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
        sample_aspect_ratio: z.string().optional(),
        duration: z.string().optional(),
        side_data_list: z.array(z.object({ rotation: z.number().optional() })).default([]),
      }),
    )
    .min(1),
  format: z.object({ format_name: z.string().default('unknown'), duration: z.string().optional() }),
});

const ENTRIES = [
  'stream=codec_name,width,height,sample_aspect_ratio,duration',
  'stream_side_data=rotation',
  'format=format_name,duration',
].join(':');

/** `4:3` as a number; `1` when it is absent or unknown (`0:1`). */
function readRatio(ratio: string | undefined): number {
  const [across = 0, down = 0] = (ratio ?? '').split(':').map(Number);
  return across > 0 && down > 0 ? across / down : 1;
}

/** An MP4 or MOV states a length for the stream, a WebM only one for the whole file. */
function readLength(durations: readonly (string | undefined)[]): number | null {
  return durations.map(Number).find((seconds) => Number.isFinite(seconds) && seconds > 0) ?? null;
}

function parseProbe(json: string): z.infer<typeof probeSchema> {
  try {
    return probeSchema.parse(JSON.parse(json));
  } catch (error) {
    throw new ConversionError(`ffprobe found no usable video stream: ${String(error)}`);
  }
}

/**
 * What ffprobe printed when it refused a file, in the words it was measured to use (ffmpeg 6.1
 * and 8.0 alike), and the cause each means. Anything else is no cause: when in doubt, the
 * generic failure.
 *
 *   - `Picture size 7680x4320 exceeds specified max pixel count 9000000`: our own pixel limit;
 *   - `Codec (prores) not on whitelist 'h264,hevc,...'`: our own codec whitelist.
 */
const CAUSES: readonly (readonly [RegExp, VideoFailureCause])[] = [
  [/picture size \d+x\d+ exceeds specified max pixel count/i, 'resolution_too_high'],
  [/codec \([^)]*\) not on whitelist/i, 'format_unsupported'],
];

/** The cause a refusal's message names, or `undefined`. */
export function causeOf(message: string): VideoFailureCause | undefined {
  return CAUSES.find(([said]) => said.test(message))?.[1];
}

/** Probe the first real video stream (`V`: an attached cover picture does not count). */
export async function probeVideo(
  ffprobePath: string,
  file: VideoFile,
  deadline: Deadline,
): Promise<ProbedVideo> {
  const answer = await runProcess(
    ffprobePath,
    [
      ...['-hide_banner', '-loglevel', 'error', '-select_streams', 'V:0'],
      ...['-show_entries', ENTRIES, '-of', 'json'],
      ...ffprobeInput(file),
    ],
    deadline,
  ).catch((error: unknown) => {
    if (!(error instanceof ConversionError)) throw error;
    throw new ConversionError(error.message, causeOf(error.message));
  });
  const { streams, format } = parseProbe(answer);
  const stream = streams[0] as (typeof streams)[number];
  return {
    container: format.format_name,
    codec: stream.codec_name,
    width: stream.width,
    height: stream.height,
    pixelAspect: readRatio(stream.sample_aspect_ratio),
    rotation: stream.side_data_list.find((data) => data.rotation !== undefined)?.rotation ?? 0,
    durationSeconds: readLength([stream.duration, format.duration]),
  };
}
