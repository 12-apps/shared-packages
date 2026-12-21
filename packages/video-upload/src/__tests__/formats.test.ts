import { describe, expect, it } from 'vitest';

import { ACCEPTED_VIDEO_CONTENT_TYPES, sniffVideo } from '../formats';

import { AVIF, HEIC, M4V, MKV, MOV_HEVC, MP4_H264, MP4_HEVC, PNG, WEBM, ZIP, ebml, ftyp } from './fixtures';

describe('sniffVideo accepts the containers by their bytes', () => {
  it('reads a camera MP4 as mp4', () => {
    expect(sniffVideo(MP4_H264)).toEqual({ container: 'mp4', contentType: 'video/mp4', brand: 'isom' });
  });

  it("reads a phone's HEVC .mov as mov", () => {
    expect(sniffVideo(MOV_HEVC)).toEqual({ container: 'mov', contentType: 'video/quicktime', brand: 'qt  ' });
  });

  it('reads an HEVC .mp4 and an .m4v as mp4', () => {
    expect(sniffVideo(MP4_HEVC)?.container).toBe('mp4');
    // Its compatible brands list `M4A `: only an audio MAJOR brand refuses.
    expect(sniffVideo(M4V)?.container).toBe('mp4');
  });

  it('accepts an unknown major brand when a compatible brand is a video one', () => {
    expect(sniffVideo(ftyp('xyz1', ['mp42']))?.container).toBe('mp4');
  });

  it('reads WebM and Matroska from the EBML DocType', () => {
    expect(sniffVideo(WEBM)).toEqual({ container: 'webm', contentType: 'video/webm', brand: 'webm' });
    expect(sniffVideo(MKV)).toEqual({ container: 'matroska', contentType: 'video/x-matroska', brand: 'matroska' });
  });

  it('lists every accepted type once', () => {
    expect(ACCEPTED_VIDEO_CONTENT_TYPES).toEqual(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska']);
  });
});

describe('sniffVideo refuses everything else', () => {
  it('refuses a PNG and a ZIP', () => {
    expect(sniffVideo(PNG)).toBeNull();
    expect(sniffVideo(ZIP)).toBeNull();
  });

  it('refuses HEIF and AVIF stills, even beside a generic ISO brand', () => {
    expect(sniffVideo(HEIC)).toBeNull();
    expect(sniffVideo(AVIF)).toBeNull();
  });

  it('refuses an audio-only file by its major brand, even beside isom and mp42', () => {
    for (const major of ['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ']) {
      expect(sniffVideo(ftyp(major, [major, 'isom', 'mp42']))).toBeNull();
    }
  });

  it('refuses an ftyp box with no video brand', () => {
    expect(sniffVideo(ftyp('abcd', ['efgh']))).toBeNull();
  });

  it('refuses an EBML document of another DocType', () => {
    expect(sniffVideo(ebml('foo'))).toBeNull();
  });

  it('refuses empty and truncated headers', () => {
    expect(sniffVideo(new Uint8Array())).toBeNull();
    expect(sniffVideo(MP4_H264.subarray(0, 10))).toBeNull();
    expect(sniffVideo(WEBM.subarray(0, 4))).toBeNull();
    // The DocType element is cut mid-string.
    expect(sniffVideo(WEBM.subarray(0, 24))).toBeNull();
  });

  it('refuses an ftyp box whose size is below its fixed part', () => {
    const bad = Uint8Array.from(MP4_H264);
    bad[3] = 8;
    expect(sniffVideo(bad)).toBeNull();
  });
});
