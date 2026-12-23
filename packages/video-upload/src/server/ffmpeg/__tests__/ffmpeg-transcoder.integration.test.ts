import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { VideoUploadConfigError } from '../../../limits';
import { harness, post } from '../../__tests__/fixtures';
import { createFfmpegTranscoder, type ApiVideoUpload, type FfmpegTranscoderConfig, type TranscodeResult } from '../../index';
import {
  FFMPEG_MISSING,
  busyClip,
  claimLength,
  codecClip,
  coverFirstClip,
  dashManifest,
  edges,
  ffmpeg,
  inspect,
  iphoneClip,
  isRunning,
  manyPictures,
  mp4Clip,
  script,
  secondPictureClip,
  unmeasuredWebm,
  webmClip,
} from './ffmpeg-fixtures';

const LIMITS = { maxBytes: 50 * 1024 * 1024, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 10 };
const HOST: FfmpegTranscoderConfig = { ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe', timeoutMs: 60_000 };
const SMALL = { width: 160, height: 90, fps: 10 };

let clips: string;
let scratch: string;

beforeAll(() => {
  clips = mkdtempSync(join(tmpdir(), 'video-upload-clips-'));
});
afterAll(() => rmSync(clips, { recursive: true, force: true }));

// Each test has a temporary folder of its own, so what a conversion leaves behind shows.
beforeEach(() => {
  scratch = mkdtempSync(join(clips, 'tmp-'));
  vi.stubEnv('TMPDIR', scratch);
});
afterEach(() => vi.unstubAllEnvs());

function convert(
  original: Uint8Array,
  contentType: string,
  { limits = LIMITS, ...host }: Partial<FfmpegTranscoderConfig> & { limits?: typeof LIMITS } = {},
): Promise<TranscodeResult> {
  return createFfmpegTranscoder({ ...HOST, ...host }).transcode({ original, contentType, limits });
}

/** Upload `video` through the route and answer its key. */
async function sendVideo(api: ApiVideoUpload, video: Uint8Array): Promise<string> {
  const { body } = await post(api, '/uploads/video', new Uint8Array(video));
  return (body as { data: { videoKey: string } }).data.videoKey;
}

function converted(result: TranscodeResult): Extract<TranscodeResult, { ok: true }> {
  if (!result.ok) throw new Error(`not converted: ${result.reason} ${result.detail ?? ''}`);
  return result;
}

function detailOf(result: TranscodeResult): string {
  if (result.ok || result.reason !== 'conversion_failed') throw new Error('expected conversion_failed');
  return result.detail ?? '';
}

/** Where the file's `moov` and `mdat` boxes start. */
function boxes(video: Uint8Array): { moov: number; mdat: number } {
  const bytes = Buffer.from(video);
  return { moov: bytes.indexOf('moov'), mdat: bytes.indexOf('mdat') };
}

describe('createFfmpegTranscoder', () => {
  it.each([
    ['an empty ffmpeg path', { ffmpegPath: '' }],
    ['an empty ffprobe path', { ffprobePath: '' }],
    ['no timeout', { timeoutMs: 0 }],
    ['an endless timeout', { timeoutMs: Number.POSITIVE_INFINITY }],
    ['a timeout past what a timer takes', { timeoutMs: 2 ** 31 }],
  ])('refuses %s', (_name, wrong) => {
    expect(() => createFfmpegTranscoder({ ...HOST, ...wrong })).toThrow(VideoUploadConfigError);
  });

  it.each(['darwin', 'win32'])('refuses to be made on %s, where it cannot limit the memory', (platform) => {
    const real = process.platform;
    Object.defineProperty(process, 'platform', { value: platform });
    try {
      expect(() => createFfmpegTranscoder(HOST)).toThrow(VideoUploadConfigError);
      expect(() => createFfmpegTranscoder(HOST)).toThrow(`on Linux, not on ${platform}`);
    } finally {
      Object.defineProperty(process, 'platform', { value: real });
    }
  });

  it('answers a failed conversion when the binary is not there, and keeps no file', async () => {
    const result = await convert(Uint8Array.of(1), 'video/mp4', { ffprobePath: '/nowhere/ffprobe' });
    expect(detailOf(result)).toMatch(/\/nowhere\/ffprobe could not be started/);
    expect(readdirSync(scratch)).toEqual([]);
  });

  it('refuses a type it has no demuxer for, and keeps no file', async () => {
    expect(detailOf(await convert(Uint8Array.of(1), 'application/x-mpegurl'))).toMatch(/no demuxer/);
    expect(readdirSync(scratch)).toEqual([]);
  });
});

/** An ffmpeg that leaves a mark when it is run at all. */
function markingFfmpeg(): { path: string; ran: () => boolean } {
  const mark = join(clips, `ran-${Math.floor(performance.now() * 1000)}`);
  return { path: script(clips, 'marking', `: > "${mark}"\nexec ffmpeg "$@"`), ran: () => existsSync(mark) };
}

const suite = FFMPEG_MISSING ? `with a real ffmpeg (SKIPPED: ${FFMPEG_MISSING})` : 'with a real ffmpeg';

describe.skipIf(FFMPEG_MISSING !== null)(suite, { timeout: 60_000 }, () => {
  afterEach(() => {
    // Success, refusal, failure and timeout alike.
    expect(readdirSync(scratch)).toEqual([]);
  });

  it('turns an upright iPhone clip into a silent H.264 MP4 with its poster', async () => {
    const original = iphoneClip(clips, { ...SMALL, seconds: 2 });
    const result = converted(await convert(original, 'video/quicktime'));

    const { streams } = inspect(clips, result.video);
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 90, height: 160 });
    expect(streams[0]?.side_data_list).toBeUndefined();
    expect(result).toMatchObject({ width: 90, height: 160 });
    expect(result.durationSeconds).toBeCloseTo(2, 1);
    // Turned clockwise, what was on the left is on top, in the video and in the poster.
    const turned = { top: 'red', bottom: 'blue' };
    expect(edges(clips, result.video)).toMatchObject(turned);
    expect(edges(clips, result.poster)).toMatchObject(turned);
    expect(inspect(clips, result.poster).streams[0]).toMatchObject({ codec_name: 'webp', width: 90, height: 160 });
    const { moov, mdat } = boxes(result.video);
    expect(moov).toBeGreaterThan(0);
    expect(moov).toBeLessThan(mdat);
  });

  it('fits an upright 4K clip into 1080 of height', async () => {
    const original = iphoneClip(clips, { width: 3840, height: 2160, seconds: 1, fps: 2 });
    expect(converted(await convert(original, 'video/quicktime'))).toMatchObject({ width: 608, height: 1080 });
  });

  it('converts a WebM the same way', async () => {
    const original = webmClip(clips, { ...SMALL, seconds: 2 });
    const result = converted(await convert(original, 'video/webm'));
    const { streams } = inspect(clips, result.video);
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 160, height: 90 });
    expect(edges(clips, result.poster)).toMatchObject({ left: 'red', right: 'blue' });
  });

  it.each([
    ['h264', 'libx264', 'video/mp4'],
    ['hevc', 'libx265', 'video/mp4'],
    ['vp8', 'libvpx', 'video/webm'],
    ['vp9', 'libvpx-vp9', 'video/webm'],
    ['av1', 'libaom-av1', 'video/webm'],
  ])('takes %s pictures', async (codec, encoder, contentType) => {
    const original = codecClip(clips, { ...SMALL, seconds: 0.5 }, encoder, contentType === 'video/mp4' ? 'mp4' : 'webm');
    expect(inspect(clips, original).streams[0]?.codec_name).toBe(codec);
    expect(converted(await convert(original, contentType))).toMatchObject({ width: 160, height: 90 });
  });

  it('takes a clip with several kinds of sound, a phone\'s data tracks and chapters, and keeps the picture', async () => {
    const original = busyClip(clips, { ...SMALL, seconds: 1 });
    const { streams, chapters } = inspect(clips, original);
    const kinds = streams.map((stream) => stream.codec_tag_string);
    expect(kinds).toEqual(['avc1', 'mp4a', 'sowt', 'alac', 'mebx', 'tmcd']);
    expect(chapters).toHaveLength(1);

    const written = inspect(clips, converted(await convert(original, 'video/quicktime')).video);
    expect(written.streams.map((stream) => stream.codec_name)).toEqual(['h264']);
    expect(written.chapters).toEqual([]);
  });

  it('converts the video and not a cover picture that comes before it', async () => {
    const original = coverFirstClip(clips, { ...SMALL, seconds: 1 });
    expect(inspect(clips, original).streams.map((stream) => stream.codec_name)).toEqual(['png', 'h264']);
    const result = converted(await convert(original, 'video/mp4'));
    expect(result).toMatchObject({ width: 160, height: 90 });
    expect(edges(clips, result.video)).toMatchObject({ left: 'red', right: 'blue' });
  });

  it('widens a clip whose stored pixels are not square', async () => {
    const original = mp4Clip(clips, { ...SMALL, seconds: 1 }, '-vf', 'setsar=4/3');
    const result = converted(await convert(original, 'video/mp4'));
    expect(result).toMatchObject({ width: 212, height: 90 });
    // 212 is 213.3 made even: the pixels are still stated as square.
    expect(inspect(clips, result.video).streams[0]?.sample_aspect_ratio).toBe('1:1');
  });

  it('keeps a picture that is all noise near 6 Mbit a second', async () => {
    const noise = ['-vf', 'noise=alls=100:allf=t+u', '-preset', 'ultrafast', '-crf', '20'];
    const original = mp4Clip(clips, { width: 640, height: 360, fps: 30, seconds: 6 }, ...noise);
    const megabits = (bytes: Uint8Array): number => (bytes.length * 8) / 6 / 1_000_000;
    expect(megabits(original)).toBeGreaterThan(20);
    expect(megabits(converted(await convert(original, 'video/mp4')).video)).toBeLessThan(9);
  });

  it('drops what the file says about itself, and caps the frame rate', async () => {
    const place = ['-metadata', 'location=-23.5-046.6/', '-metadata', 'title=home'];
    const original = mp4Clip(clips, { ...SMALL, fps: 120, seconds: 1 }, ...place);
    expect(inspect(clips, original).format.tags).toMatchObject({ title: 'home' });

    const { format, streams } = inspect(clips, converted(await convert(original, 'video/mp4')).video);
    expect(format.tags).not.toHaveProperty('title');
    expect(format.tags).not.toHaveProperty('location');
    const [frames = 0, per = 1] = (streams[0]?.avg_frame_rate ?? '').split('/').map(Number);
    expect(frames / per).toBeLessThanOrEqual(61);
  });

  it.each([
    ['a clip shorter than a second', { ...SMALL, seconds: 0.5 }],
    ['one that lasts just over a second, its last frame before it', { ...SMALL, seconds: 1.2, fps: 2.5 }],
  ])('takes the first frame as the poster of %s', async (_name, clip) => {
    const result = converted(await convert(mp4Clip(clips, clip), 'video/mp4'));
    expect(inspect(clips, result.poster).streams[0]).toMatchObject({ codec_name: 'webp', width: 160 });
  });

  it('takes the poster from the frame at one second', async () => {
    // Red for the first second, blue from there on.
    const path = join(clips, 'change.mp4');
    const parts = 'color=red:s=160x90:r=10:d=1[a];color=blue:s=160x90:r=10:d=1[b];[a][b]concat';
    ffmpeg('-f', 'lavfi', '-i', parts, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path);
    const result = converted(await convert(readFileSync(path), 'video/mp4'));
    expect(edges(clips, result.poster).top).toBe('blue');
  });

  describe('the length', () => {
    it('refuses a clip that states 61 s without converting it', async () => {
      const marking = markingFfmpeg();
      const original = webmClip(clips, { ...SMALL, fps: 1, seconds: 61 });
      const result = await convert(original, 'video/webm', { ffmpegPath: marking.path });
      expect(result).toEqual({ ok: false, reason: 'too_long' });
      expect(marking.ran()).toBe(false);
    });

    it('takes a clip of exactly the limit', async () => {
      const original = mp4Clip(clips, { ...SMALL, fps: 1, seconds: 60 });
      expect(converted(await convert(original, 'video/mp4')).durationSeconds).toBeCloseTo(60, 0);
    });

    it('measures a recording that states no length, and refuses it over the limit', async () => {
      const short = unmeasuredWebm({ ...SMALL, seconds: 2 });
      expect(inspect(clips, short).format.duration).toBeUndefined();
      expect(converted(await convert(short, 'video/webm')).durationSeconds).toBeCloseTo(2, 1);

      const long = unmeasuredWebm({ ...SMALL, fps: 1, seconds: 61 });
      expect(await convert(long, 'video/webm')).toEqual({ ok: false, reason: 'too_long' });
    });

    it('refuses a clip over the limit whose header states less', async () => {
      const honest = webmClip(clips, { ...SMALL, fps: 1, seconds: 90 });
      const lying = claimLength(honest, 5);
      expect(Number(inspect(clips, lying).format.duration)).toBe(5);
      expect(await convert(lying, 'video/webm')).toEqual({ ok: false, reason: 'too_long' });
    });

    it('stops converting two seconds past the limit, however long the clip goes on', async () => {
      // An ffmpeg that keeps a copy of the video it wrote, whose folder is gone after a refusal.
      const kept = join(clips, 'kept.mp4');
      const body = `ffmpeg "$@" || exit 1\nfor last; do :; done\ncp "$last" "${kept}"`;
      const original = unmeasuredWebm({ ...SMALL, fps: 1, seconds: 90 });
      const result = await convert(original, 'video/webm', { ffmpegPath: script(clips, 'keeping', body) });
      expect(result).toEqual({ ok: false, reason: 'too_long' });
      expect(Number(inspect(clips, readFileSync(kept)).format.duration)).toBeCloseTo(62, 0);
    });
  });

  describe('a file made to exhaust the memory', () => {
    // Small versions of files that took 2 to 4 GB: what must hold is the refusal.
    it.each([
      ['more streams than a phone writes', () => manyPictures(clips, { ...SMALL, seconds: 0.2 }, 'libx264', 17), /max_streams/],
      ['PNG pictures', () => manyPictures(clips, { ...SMALL, seconds: 0.2 }, 'png', 2), /\(png\) not on whitelist/],
      [
        'a picture larger than 4K',
        () => mp4Clip(clips, { width: 4096, height: 2200, fps: 1, seconds: 1 }, '-preset', 'ultrafast'),
        /4096x2200 exceeds specified max pixel count/,
      ],
    ])('refuses %s before converting anything', async (_name, original, why) => {
      const marking = markingFfmpeg();
      const result = await convert(original(), 'video/quicktime', { ffmpegPath: marking.path });
      expect(detailOf(result)).toMatch(why);
      expect(marking.ran()).toBe(false);
    });

    it('takes the largest 4K picture there is, held upright', async () => {
      const flat = join(clips, 'flat-4k.mp4');
      const upright = join(clips, 'upright-4k.mp4');
      const clip = { width: 4096, height: 2160, fps: 2, seconds: 1 };
      writeFileSync(flat, mp4Clip(clips, clip, '-preset', 'ultrafast'));
      ffmpeg('-display_rotation', '-90', '-i', flat, '-c', 'copy', upright);
      const result = converted(await convert(readFileSync(upright), 'video/mp4'));
      expect(result).toMatchObject({ width: 570, height: 1080 });
    });

    it('gives every ffprobe and ffmpeg it runs the same limits', async () => {
      const log = join(clips, 'commands.txt');
      const memory = join(clips, 'memory.txt');
      const logging = (tool: string): string =>
        script(clips, `logging-${tool}`, `echo "${tool} $*" >> "${log}"\nulimit -v >> "${memory}"\nexec ${tool} "$@"`);
      const host = { ffmpegPath: logging('ffmpeg'), ffprobePath: logging('ffprobe') };
      converted(await convert(mp4Clip(clips, { ...SMALL, seconds: 2 }), 'video/mp4', host));

      const commands = readFileSync(log, 'utf8').trim().split('\n');
      expect(commands.map((command) => command.split(' ')[0])).toEqual(['ffprobe', 'ffmpeg', 'ffprobe', 'ffmpeg']);
      // AV1 is there by each name a build may give its decoder.
      const codecs = 'h264,hevc,vp8,vp9,libdav1d,libaom-av1,av1';
      expect(readFileSync(memory, 'utf8')).toBe('1536000\n'.repeat(4));
      for (const command of commands) {
        const beforeInput = command.slice(0, command.indexOf(' -i '));
        expect(beforeInput).toContain('-max_alloc 40000000 -max_streams 16 -max_pixels 9000000');
        expect(beforeInput).toContain('-protocol_whitelist file -format_whitelist mov -f mov');
        expect(beforeInput).toContain('-enable_drefs 0 -use_absolute_path 0');
        // ffprobe decodes nothing. ffmpeg does, on two threads whatever the machine has.
        const own = command.startsWith('ffprobe')
          ? `-nofind_stream_info -codec_whitelist:V:0 ${codecs} `
          : `-threads 2 -codec_whitelist ${codecs} `;
        expect(beforeInput).toContain(own);
      }
      expect(commands[1]?.split(' -i ')[1]).toContain('-threads 4');
      expect(commands[3]?.split(' -i ')[1]).toContain('-threads 1');
    });

    it('answers a failed conversion when memory ran out and ffmpeg wrote part of the video', async () => {
      // What a real ffmpeg did: no room for most of the pictures, a short video, and an exit with 0.
      const partial = script(clips, 'partial', 'echo "[h264] get_buffer() failed" >&2\nexec ffmpeg -t 0.2 "$@"');
      const original = mp4Clip(clips, { ...SMALL, seconds: 2 });
      expect(detailOf(await convert(original, 'video/mp4', { ffmpegPath: partial }))).toMatch(/out of memory/);
    });

    it('takes a clip with a second picture of another codec, and keeps the first', async () => {
      const original = secondPictureClip(clips, { ...SMALL, seconds: 1 });
      expect(inspect(clips, original).streams.map((stream) => stream.codec_name)).toEqual(['h264', 'mjpeg']);
      const result = converted(await convert(original, 'video/quicktime'));
      expect(edges(clips, result.video)).toMatchObject({ left: 'red', right: 'blue' });
    });
  });

  describe('a file that cannot be converted', () => {
    it('ends failed when only its header is a video', async () => {
      const header = mp4Clip(clips, { ...SMALL, seconds: 1 }).subarray(0, 32);
      const corrupt = Buffer.concat([header, Buffer.alloc(4096, 0x5a)]);
      expect(detailOf(await convert(corrupt, 'video/mp4'))).toMatch(/ffprobe ended with/);
    });

    it('ends failed when its pictures are destroyed', async () => {
      const original = mp4Clip(clips, { ...SMALL, seconds: 1 }, '-movflags', '+faststart');
      const { mdat } = boxes(original);
      const corrupt = Buffer.concat([original.subarray(0, mdat + 4), Buffer.alloc(original.length - mdat - 4, 0x5a)]);
      expect(detailOf(await convert(corrupt, 'video/mp4'))).not.toBe('');
    });

    it('ends failed when it holds sound alone', async () => {
      const path = join(clips, 'sound.mp4');
      ffmpeg('-f', 'lavfi', '-i', 'sine=d=1', '-c:a', 'aac', path);
      expect(detailOf(await convert(readFileSync(path), 'video/mp4'))).toMatch(/no usable video stream/);
    });
  });

  it('tells the host only the reason through processVideo, and the log the rest', async () => {
    const { api, records, leaves, logged } = harness({ transcoder: createFfmpegTranscoder(HOST), limits: LIMITS });
    const good = await sendVideo(api, mp4Clip(clips, { ...SMALL, seconds: 1 }));
    await api.processVideo(good);
    expect((await records.get(good))?.state).toEqual({
      ...{ status: 'ready', width: 160, height: 90 },
      durationSeconds: expect.closeTo(1, 1) as number,
    });
    expect(leaves()).toEqual(['poster.webp', 'video.mp4']);

    const header = mp4Clip(clips, { ...SMALL, seconds: 1 }).subarray(0, 32);
    const corrupt = await sendVideo(api, Buffer.concat([header, Buffer.alloc(4096, 0x5a)]));
    await api.processVideo(corrupt);
    expect((await records.get(corrupt))?.state).toEqual({ status: 'failed', reason: 'conversion_failed' });
    expect(leaves()).toEqual(['poster.webp', 'video.mp4']);
    expect((logged.mock.calls[0]?.[1] as { error: Error }).error.message).toMatch(/^ffprobe ended with/);
  });

  describe('a manifest sent as a video', () => {
    it.each(['video/mp4', 'video/webm'])('opens none of the addresses or files it names, as %s', async (type) => {
      const hits: string[] = [];
      const server = createServer((request, response) => {
        hits.push(request.url ?? '');
        response.end();
      });
      await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
      try {
        const { port } = server.address() as AddressInfo;
        const local = join(clips, 'local.mp4');
        const fragmented = ['-movflags', '+frag_keyframe+empty_moov+default_base_moof'];
        writeFileSync(local, mp4Clip(clips, { ...SMALL, seconds: 1 }, ...fragmented));
        for (const address of [local, `http://127.0.0.1:${port}/clip.mp4`]) {
          expect(detailOf(await convert(dashManifest(address), type))).toMatch(/ffprobe ended with/);
        }
        expect(hits).toEqual([]);
      } finally {
        await new Promise((closed) => server.close(closed));
      }
    });
  });

  it('kills a conversion that passes the timeout, down to the encoder a wrapper started', async () => {
    // `-re` reads the clip at its own pace: 30 s of work, so the timeout always comes first.
    const pidFile = join(clips, 'encoder.pid');
    const slow = script(clips, 'slow', `ffmpeg -re "$@" &\necho $! > "${pidFile}"\nwait`);
    const original = mp4Clip(clips, { ...SMALL, seconds: 30 });
    const started = performance.now();
    const result = await convert(original, 'video/mp4', { ffmpegPath: slow, timeoutMs: 2000 });
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(detailOf(result)).toMatch(/passed the 2000 ms timeout and was killed/);
    const pid = Number(readFileSync(pidFile, 'utf8'));
    expect(pid).toBeGreaterThan(1);
    expect(isRunning(pid)).toBe(false);
  });
});
