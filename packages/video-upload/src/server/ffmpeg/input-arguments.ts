/**
 * How ffprobe and ffmpeg open a file. Every read goes through here, so neither can
 * run without the limits: the file is an upload, and nothing it says is trusted.
 */

/** The two demuxers an accepted upload can need. */
export type Demuxer = 'mov' | 'matroska';

/** A file and the demuxer it is opened with. */
export interface VideoFile {
  path: string;
  demuxer: Demuxer;
}

/**
 * The decoders a picture may use: what phones and browsers record. Others can hold far
 * more memory per pixel, and a few MB of PNG would open into gigabytes.
 * `libdav1d`, `libaom-av1` and `av1` are one codec, by the name each build gives it.
 */
const PICTURE_DECODERS = 'h264,hevc,vp8,vp9,libdav1d,libaom-av1,av1';

/** 4096x2160, held either way, with a little room. An 8K file can take three times the memory. */
const MAX_PIXELS = 9_000_000;

/** Room for a phone's picture, its sound and its own data tracks. */
const MAX_STREAMS = 16;

/**
 * The largest block of memory asked for at once, in bytes. It must hold one 4K picture;
 * a file of a few KB can claim a list of frames that takes gigabytes.
 */
const MAX_BLOCK = 40_000_000;

/** Pictures decoded at once. Left alone ffmpeg takes one per core, each with its own memory. */
const DECODER_THREADS = 2;

/**
 * Open the file as `demuxer` and nothing else. ffmpeg otherwise picks a demuxer by
 * content, and a DASH manifest makes it open the addresses and local files the
 * upload names. The whitelists hold for anything opened from inside the file too, and
 * a MOV's references to other files stay unread.
 */
function limitedInput({ path, demuxer }: VideoFile): string[] {
  return [
    ...['-max_alloc', String(MAX_BLOCK), '-max_streams', String(MAX_STREAMS)],
    ...['-max_pixels', String(MAX_PIXELS)],
    ...['-protocol_whitelist', 'file', '-format_whitelist', demuxer, '-f', demuxer],
    ...(demuxer === 'mov' ? ['-enable_drefs', '0', '-use_absolute_path', '0'] : []),
    ...['-i', path],
  ];
}

/**
 * For ffprobe. It reads the headers and decodes nothing (`-nofind_stream_info`): it
 * would otherwise decode a picture of every stream. `:V:0` keeps the list to the first
 * real picture, the one converted, because ffprobe refuses the whole file over one stream
 * that is not on it, and a phone's sound, a cover or a second picture is no reason to
 * refuse a clip.
 */
export function ffprobeInput(file: VideoFile): string[] {
  return ['-nofind_stream_info', '-codec_whitelist:V:0', PICTURE_DECODERS, ...limitedInput(file)];
}

/**
 * For ffmpeg, which does look into every stream first: a recording's frame rate is
 * known no other way. Without `:V` the list covers that look too, and a stream that is not
 * on it, such as the sound, is left alone.
 */
export function ffmpegInput(file: VideoFile): string[] {
  return ['-threads', String(DECODER_THREADS), '-codec_whitelist', PICTURE_DECODERS, ...limitedInput(file)];
}
