/* eslint-disable test-flakiness/no-unmocked-fs --
   real clips from a real ffmpeg, in a temporary folder each run makes and removes: a
   mocked file system would leave nothing for ffmpeg to read. */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Clips made on the spot by the machine's own ffmpeg, a few KB each: no binary is
 * committed. The left half of each is red and the right half blue, so a test can see
 * which way the picture was turned.
 */

const NEEDED_ENCODERS = ['libx264', 'libx265', 'libvpx', 'libvpx-vp9', 'libaom-av1', 'libwebp'];

function whyMissing(): string | null {
  for (const binary of ['ffmpeg', 'ffprobe']) {
    if (spawnSync(binary, ['-version']).status !== 0) return `${binary} is not on the PATH`;
  }
  const listed = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  const absent = NEEDED_ENCODERS.filter((name) => !new RegExp(`\\s${name}\\s`).test(listed));
  return absent.length > 0 ? `this ffmpeg has no ${absent.join(', ')}` : null;
}

/** Why the tests that convert cannot run here, or `null` when they can. */
export const FFMPEG_MISSING = whyMissing();

export function ffmpeg(...args: string[]): Buffer {
  return execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args], {
    maxBuffer: 64 * 1024 * 1024,
  });
}

interface Clip {
  width: number;
  height: number;
  seconds: number;
  fps: number;
}

function picture({ width, height, seconds, fps }: Clip): string[] {
  const halves = `color=red:s=${width / 2}x${height}:r=${fps}:d=${seconds},pad=${width}:${height}:0:0:blue`;
  return ['-f', 'lavfi', '-i', halves];
}

const SOUND = (seconds: number): string[] => ['-f', 'lavfi', '-i', `sine=d=${seconds}`];

/** What an iPhone writes held upright: HEVC stored on its side, a flag to turn it, and sound. */
export function iphoneClip(folder: string, clip: Clip): Buffer {
  const flat = join(folder, 'flat.mov');
  const turned = join(folder, 'turned.mov');
  const hevc = ['-c:v', 'libx265', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-c:a', 'aac'];
  ffmpeg(...picture(clip), ...SOUND(clip.seconds), ...hevc, flat);
  ffmpeg('-display_rotation', '-90', '-i', flat, '-c', 'copy', turned);
  return readFileSync(turned);
}

export function webmClip(folder: string, clip: Clip): Buffer {
  const path = join(folder, 'clip.webm');
  ffmpeg(...picture(clip), ...SOUND(clip.seconds), '-c:v', 'libvpx', '-c:a', 'libopus', path);
  return readFileSync(path);
}

/** A browser's recording: written to a pipe, so its header states no length. */
export function unmeasuredWebm(clip: Clip): Buffer {
  return ffmpeg(...picture(clip), '-c:v', 'libvpx', '-f', 'webm', 'pipe:1');
}

/** The same WebM, its header changed to state `seconds`. */
export function claimLength(webm: Uint8Array, seconds: number): Buffer {
  const copy = Buffer.from(webm);
  // The EBML Duration element: its id, then "8 bytes follow", then a float of milliseconds.
  const at = copy.indexOf(Buffer.from([0x44, 0x89, 0x88]));
  if (at < 0) throw new Error('the clip states no length');
  copy.writeDoubleBE(seconds * 1000, at + 3);
  return copy;
}

export function mp4Clip(folder: string, clip: Clip, ...options: string[]): Buffer {
  const path = join(folder, 'clip.mp4');
  ffmpeg(...picture(clip), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...options, path);
  return readFileSync(path);
}

/** What a phone adds to a clip: sound in three codecs, timed data, a timecode and chapters. */
export function busyClip(folder: string, clip: Clip): Buffer {
  const chapters = join(folder, 'chapters.txt');
  const path = join(folder, 'busy.mov');
  writeFileSync(chapters, ';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=500\ntitle=home\n');
  const maps = ['-map', '0', '-map', '1', '-map', '1', '-map', '1', '-map_chapters', '2'];
  const sound = ['-c:a:0', 'aac', '-c:a:1', 'pcm_s16le', '-c:a:2', 'alac'];
  const video = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-timecode', '01:00:00:00'];
  ffmpeg(...picture(clip), ...SOUND(clip.seconds), '-i', chapters, ...maps, ...video, ...sound, path);
  // The chapters' track, renamed to the kind an iPhone writes, which ffmpeg cannot make.
  const bytes = readFileSync(path).toString('latin1');
  return Buffer.from(bytes.replace(/(stsd[^]{12})text/, '$1mebx'), 'latin1');
}

/** An MP4 whose first stream is a green PNG cover, the video coming after it. */
export function coverFirstClip(folder: string, clip: Clip): Buffer {
  const cover = join(folder, 'cover.png');
  const video = join(folder, 'video.mp4');
  const path = join(folder, 'covered.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'color=green:s=64x64', '-frames:v', '1', cover);
  writeFileSync(video, mp4Clip(folder, clip));
  ffmpeg('-i', video, '-i', cover, '-map', '0', '-map', '1', '-c', 'copy', '-disposition:v:1', 'attached_pic', path);
  const bytes = readFileSync(path);
  // ffmpeg writes the cover (`udta`) at the end of the header: move it ahead of the tracks.
  const moov = bytes.indexOf('moov') + 4;
  const track = moov + bytes.readUInt32BE(moov);
  const udta = bytes.indexOf('udta', track) - 4;
  const end = udta + bytes.readUInt32BE(udta);
  const [head, tracks, tail] = [bytes.subarray(0, track), bytes.subarray(track, udta), bytes.subarray(end)];
  return Buffer.concat([head, bytes.subarray(udta, end), tracks, tail]);
}

/** A clip in one codec and container, with nothing else in it. */
export function codecClip(folder: string, clip: Clip, encoder: string, container: 'mp4' | 'webm'): Buffer {
  const path = join(folder, `codec.${container}`);
  ffmpeg(...picture(clip), '-c:v', encoder, '-pix_fmt', 'yuv420p', path);
  return readFileSync(path);
}

/** An H.264 clip whose second video stream is Motion JPEG, and not marked as a cover. */
export function secondPictureClip(folder: string, clip: Clip): Buffer {
  const path = join(folder, 'second.mov');
  const maps = ['-map', '0', '-map', '0', '-c:v:0', 'libx264', '-pix_fmt:v:0', 'yuv420p', '-c:v:1', 'mjpeg'];
  ffmpeg(...picture(clip), ...maps, '-pix_fmt:v:1', 'yuvj420p', path);
  return readFileSync(path);
}

/** `count` pictures side by side in one file, each a stream of its own. */
export function manyPictures(folder: string, clip: Clip, codec: 'libx264' | 'png', count: number): Buffer {
  const path = join(folder, 'many.mov');
  const maps = Array.from({ length: count }, () => ['-map', '0:v']).flat();
  ffmpeg(...picture(clip), ...maps, '-c:v', codec, path);
  return readFileSync(path);
}

/**
 * A DASH manifest whose video is at `address`. An ffmpeg left to choose its demuxer
 * recognises it whatever the file is called, and opens the address.
 */
export function dashManifest(address: string): Buffer {
  return Buffer.from(`<?xml version="1.0"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT1S"
 profiles="urn:mpeg:dash:profile:isoff-on-demand:2011"><Period><AdaptationSet mimeType="video/mp4">
<Representation id="1" bandwidth="1000" codecs="avc1.64000a" width="160" height="90">
<BaseURL>${address}</BaseURL></Representation></AdaptationSet></Period></MPD>`);
}

/** Write an executable shell script, to stand in for a binary. */
export function script(folder: string, name: string, body: string): string {
  const path = join(folder, name);
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
  return path;
}

interface Inspected {
  streams: {
    codec_type: string;
    codec_name: string;
    width: number;
    height: number;
    codec_tag_string: string;
    pix_fmt?: string;
    sample_aspect_ratio?: string;
    avg_frame_rate: string;
    side_data_list?: unknown[];
  }[];
  chapters: unknown[];
  format: { duration?: string; tags?: Record<string, string> };
}

/** ffprobe's own word on a finished file. */
export function inspect(folder: string, bytes: Uint8Array): Inspected {
  const path = join(folder, 'inspected');
  writeFileSync(path, bytes);
  const json = execFileSync(
    'ffprobe',
    ['-loglevel', 'error', '-show_streams', '-show_format', '-show_chapters', '-of', 'json', path],
    { encoding: 'utf8' },
  );
  return JSON.parse(json) as Inspected;
}

/** The colours at the picture's top, bottom, left and right, `red` or `blue`. */
export function edges(folder: string, bytes: Uint8Array): Record<'top' | 'bottom' | 'left' | 'right', string> {
  const path = join(folder, 'seen');
  writeFileSync(path, bytes);
  const size = 9;
  const raw = ['-frames:v', '1', '-vf', `scale=${size}:${size}:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo'];
  const pixels = ffmpeg('-i', path, ...raw, 'pipe:1');
  const colour = (x: number, y: number): string => {
    const at = (y * size + x) * 3;
    return (pixels[at] ?? 0) > (pixels[at + 2] ?? 0) ? 'red' : 'blue';
  };
  return { top: colour(4, 1), bottom: colour(4, 7), left: colour(1, 4), right: colour(7, 4) };
}

/** Is the process still running? One that ended and waits to be collected is not. */
export function isRunning(pid: number): boolean {
  const { stdout } = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' });
  const state = stdout.trim();
  return state !== '' && !state.startsWith('Z');
}
