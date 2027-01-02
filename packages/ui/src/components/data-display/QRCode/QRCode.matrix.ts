import qrcode from 'qrcode-generator';

import type { QRCodeLevel } from './QRCode.base';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';

/** The dark ink and the light ground a scanner expects; never themed, so a dark mode cannot invert it. */
export const QR_DARK = ABSOLUTE_INK.black;
export const QR_LIGHT = ABSOLUTE_INK.white;
export const QR_DEFAULT_SIZE = 128;
export const QR_DEFAULT_LEVEL: QRCodeLevel = 'M';
export const QR_TEST_ID = 'qr-code';

/**
 * `text` as a string of one char per UTF-8 byte. `qrcode-generator` encodes
 * byte mode by taking each char's low byte, which truncates anything past
 * Latin-1 ("ç" survives, "€" and an emoji do not); handing it the UTF-8 bytes
 * this way makes every scanner read back the original text.
 */
export function utf8Bytes(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x80) out += String.fromCharCode(code);
    else if (code < 0x800) out += String.fromCharCode(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000)
      out += String.fromCharCode(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else
      out += String.fromCharCode(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
  }
  return out;
}

export interface QRMatrix {
  /** Modules per side, quiet zone included: the SVG's viewBox side. */
  readonly side: number;
  /** Every dark module as one path, each row's runs merged (`M x y h w v1 h-w z`). */
  readonly path: string;
}

/** One row's dark runs, each as a 1-module-high rectangle, in a single pass. */
function rowPath(isDark: (col: number) => boolean, count: number, y: number, margin: number): string {
  let out = '';
  let start = -1;
  for (let col = 0; col <= count; col += 1) {
    const dark = col < count && isDark(col);
    if (dark && start < 0) start = col;
    if (!dark && start >= 0) {
      out += `M${start + margin} ${y}h${col - start}v1h-${col - start}z`;
      start = -1;
    }
  }
  return out;
}

/**
 * The code for `value` as one SVG path on a `side`×`side` grid. The type
 * number is left at 0, so the encoder picks the smallest version that fits.
 */
export function qrMatrix(value: string, level: QRCodeLevel = QR_DEFAULT_LEVEL, quietZone = 0): QRMatrix {
  const code = qrcode(0, level);
  code.addData(utf8Bytes(value), 'Byte');
  code.make();
  const count = code.getModuleCount();
  const margin = Math.max(0, Math.floor(quietZone));
  const rows = Array.from({ length: count }, (_, row) =>
    rowPath((col) => code.isDark(row, col), count, row + margin, margin),
  );
  return { side: count + margin * 2, path: rows.join('') };
}
