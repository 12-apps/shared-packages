/**
 * The video formats an upload accepts, read from the BYTES.
 *
 * The declared `Content-Type` and the file name are never consulted: a browser
 * derives both from the extension, so a PNG renamed `clip.mp4` arrives declared
 * as `video/mp4`. What decides is the container's own header, which a file
 * cannot fake without becoming that container:
 *
 * - **ISO base media** (MP4, MOV, M4V): an `ftyp` box first, whose major brand
 *   (or, failing that, one of its compatible brands) names a video brand. A
 *   phone's HEVC `.mov` is `qt  `; an HEVC `.mp4` carries `hvc1`/`hev1` or a
 *   plain `isom`/`mp42`. The codec inside is the conversion's question, not this
 *   one: every accepted upload is converted, so the allowlist is about
 *   containers.
 * - **EBML** (WebM, Matroska): the `1A 45 DF A3` header, whose `DocType` is
 *   `webm` or `matroska`.
 *
 * The same ISO box carries still images too (HEIC, AVIF), so an image brand is
 * refused even when it also lists a generic compatible brand such as `iso8`.
 */

/** A container this package accepts. */
export type VideoContainer = 'mp4' | 'mov' | 'webm' | 'matroska';

/** What the bytes were found to be. */
export interface SniffedVideo {
  container: VideoContainer;
  /** The MIME type the container is served as before conversion. */
  contentType: string;
  /** The ISO major brand (`isom`, `qt  `) or the EBML DocType (`webm`). */
  brand: string;
}

/** Every accepted container's MIME type — the browser half's `accept` list. */
export const VIDEO_CONTENT_TYPES: Readonly<Record<VideoContainer, string>> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  matroska: 'video/x-matroska',
};

/** The accepted types, as a list. */
export const ACCEPTED_VIDEO_CONTENT_TYPES: readonly string[] = Object.values(VIDEO_CONTENT_TYPES);

/**
 * How many leading bytes {@link sniffVideo} needs. A caller reading a stream
 * hands over at least this much; fewer can still be enough for a short header.
 */
export const VIDEO_SNIFF_BYTES = 64;

/** ISO brands that name a video file. Four characters each, space-padded. */
const VIDEO_BRANDS: ReadonlySet<string> = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'mp71',
  'avc1',
  'hvc1',
  'hev1',
  'M4V ',
  'M4VH',
  'M4VP',
  'qt  ',
]);

/** ISO brands that name a STILL image (HEIF, AVIF) — never a video. */
const IMAGE_BRANDS: ReadonlySet<string> = new Set([
  'mif1',
  'mif2',
  'msf1',
  'heic',
  'heix',
  'heim',
  'heis',
  'hevc',
  'hevx',
  'avif',
  'avis',
  'avio',
  'miaf',
  'jpeg',
]);

/**
 * MAJOR brands of an audio-only file (iTunes AAC, audiobooks, Flash audio).
 * Checked on the major brand only: a real `.m4v` lists `M4A ` among its
 * compatible brands, and that file is a video.
 */
const AUDIO_MAJOR_BRANDS: ReadonlySet<string> = new Set(['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ']);

const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3] as const;
const EBML_DOCTYPE_ID = 0x4282;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = start; i < start + length; i += 1) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
}

function uint32(bytes: Uint8Array, at: number): number {
  return (
    (bytes[at] ?? 0) * 0x1000000 +
    ((bytes[at + 1] ?? 0) << 16) +
    ((bytes[at + 2] ?? 0) << 8) +
    (bytes[at + 3] ?? 0)
  );
}

/** The brands an `ftyp` box lists: the major one, then the compatible ones. */
function ftypBrands(bytes: Uint8Array): { major: string; compatible: string[] } | null {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== 'ftyp') return null;
  const size = uint32(bytes, 0);
  // A size below the box's own fixed part cannot be an ftyp box. `1` (a 64-bit
  // size follows) and `0` (to the end of file) never occur on a real ftyp.
  if (size < 16) return null;
  const end = Math.min(size, bytes.length);
  const compatible: string[] = [];
  for (let at = 16; at + 4 <= end; at += 4) compatible.push(ascii(bytes, at, 4));
  return { major: ascii(bytes, 8, 4), compatible };
}

function sniffIso(bytes: Uint8Array): SniffedVideo | null {
  const brands = ftypBrands(bytes);
  if (!brands) return null;
  if (AUDIO_MAJOR_BRANDS.has(brands.major)) return null;
  const all = [brands.major, ...brands.compatible];
  if (all.some((brand) => IMAGE_BRANDS.has(brand))) return null;
  if (!all.some((brand) => VIDEO_BRANDS.has(brand))) return null;
  const container: VideoContainer = brands.major === 'qt  ' ? 'mov' : 'mp4';
  return { container, contentType: VIDEO_CONTENT_TYPES[container], brand: brands.major };
}

/** An EBML variable-length integer: its length in bytes and its value. */
interface Vint {
  length: number;
  value: number;
}

/**
 * Read a vint at `at`. `keepMarker` keeps the length marker bit, which is how
 * EBML element IDs are written; sizes drop it.
 */
function readVint(bytes: Uint8Array, at: number, keepMarker: boolean): Vint | null {
  const first = bytes[at];
  if (first === undefined || first === 0) return null;
  let length = 1;
  while (length <= 8 && (first & (0x80 >> (length - 1))) === 0) length += 1;
  if (length > 8 || at + length > bytes.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  for (let i = 1; i < length; i += 1) value = value * 256 + (bytes[at + i] ?? 0);
  return { length, value };
}

/** The EBML header's DocType, or `matroska` (the spec's default) when absent. */
function ebmlDocType(bytes: Uint8Array): string | null {
  if (!EBML_MAGIC.every((byte, i) => bytes[i] === byte)) return null;
  const headerSize = readVint(bytes, 4, false);
  if (!headerSize) return null;
  const start = 4 + headerSize.length;
  const end = Math.min(start + headerSize.value, bytes.length);
  let at = start;
  while (at < end) {
    const id = readVint(bytes, at, true);
    if (!id) return null;
    const size = readVint(bytes, at + id.length, false);
    if (!size) return null;
    const data = at + id.length + size.length;
    if (id.value === EBML_DOCTYPE_ID) {
      if (data + size.value > bytes.length) return null;
      return ascii(bytes, data, size.value);
    }
    at = data + size.value;
  }
  return 'matroska';
}

function sniffEbml(bytes: Uint8Array): SniffedVideo | null {
  const docType = ebmlDocType(bytes);
  if (docType !== 'webm' && docType !== 'matroska') return null;
  return { container: docType, contentType: VIDEO_CONTENT_TYPES[docType], brand: docType };
}

/**
 * What video container `bytes` start with, or `null` when they are not one of
 * the accepted formats — whatever the upload declared itself to be.
 */
export function sniffVideo(bytes: Uint8Array): SniffedVideo | null {
  return sniffIso(bytes) ?? sniffEbml(bytes);
}
