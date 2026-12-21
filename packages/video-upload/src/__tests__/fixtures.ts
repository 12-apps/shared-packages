/**
 * Tiny container headers, built byte by byte: the first bytes of real files,
 * never a committed binary. Each is what a recorder or encoder writes first.
 */

function bytes(...parts: (number[] | string)[]): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  for (const part of parts) {
    if (typeof part === 'string') for (const ch of part) out.push(ch.charCodeAt(0));
    else out.push(...part);
  }
  return Uint8Array.from(out);
}

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

/** An `ftyp` box with `major` and `compatible` brands, then the start of `mdat`. */
export function ftyp(major: string, compatible: string[]): Uint8Array<ArrayBuffer> {
  const size = 16 + compatible.length * 4;
  return bytes(u32(size), 'ftyp', major, u32(0x200), ...compatible, u32(8), 'mdat');
}

/** A camera MP4 (H.264): `isom` with `iso2`, `avc1`, `mp41`. */
export const MP4_H264 = ftyp('isom', ['isom', 'iso2', 'avc1', 'mp41']);

/** A phone's HEVC `.mov`: QuickTime brand, then a `wide` box. */
export const MOV_HEVC = bytes(u32(20), 'ftyp', 'qt  ', u32(0), 'qt  ', u32(8), 'wide', u32(8), 'mdat');

/** An HEVC `.mp4` from an encoder: `iso4`, compatible with `hvc1`. */
export const MP4_HEVC = ftyp('iso4', ['iso4', 'hvc1']);

/** An `.m4v` export. */
export const M4V = ftyp('M4V ', ['M4V ', 'M4A ', 'mp42', 'isom']);

/** An EBML header with `docType`, the way WebM and Matroska writers start. */
export function ebml(docType: string): Uint8Array<ArrayBuffer> {
  const body = [
    [0x42, 0x86, 0x81, 0x01], // EBMLVersion 1
    [0x42, 0xf7, 0x81, 0x01], // EBMLReadVersion 1
    [0x42, 0xf2, 0x81, 0x04], // EBMLMaxIDLength 4
    [0x42, 0xf3, 0x81, 0x08], // EBMLMaxSizeLength 8
    [0x42, 0x82, 0x80 | docType.length, ...[...docType].map((c) => c.charCodeAt(0))],
    [0x42, 0x87, 0x81, 0x04], // DocTypeVersion
    [0x42, 0x85, 0x81, 0x02], // DocTypeReadVersion
  ].flat();
  return bytes([0x1a, 0x45, 0xdf, 0xa3, 0x80 | body.length], body, [0x18, 0x53, 0x80, 0x67]);
}

export const WEBM = ebml('webm');
export const MKV = ebml('matroska');

/** A PNG's signature and IHDR start. */
export const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], u32(13), 'IHDR');

/** A ZIP's local file header. */
export const ZIP = bytes([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00], 'mimetypeapplication');

/** An iPhone HEIC photo: the same ISO box, with an image brand. */
export const HEIC = ftyp('heic', ['mif1', 'heic']);

/** An AVIF image listing a generic ISO brand beside its image brands. */
export const AVIF = ftyp('avif', ['avif', 'mif1', 'miaf', 'iso8', 'mp42']);
