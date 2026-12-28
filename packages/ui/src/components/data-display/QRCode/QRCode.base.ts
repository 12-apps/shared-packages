/**
 * THE QR CODE BOTH RENDERERS DRAW.
 *
 * One matrix (`QRCode.matrix.ts`, plain TypeScript over `qrcode-generator`),
 * drawn as one SVG path: an `<svg>` on the web, `react-native-svg` on a device.
 * A screen that shows a code a phone will scan imports this entry instead of
 * a QR library, so it runs on both.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

import type { BoxPx } from '../../layout/Box/box-px';

/** How much of the code may be damaged and still read: about 7%, 15%, 25% or 30%. */
export type QRCodeLevel = 'L' | 'M' | 'Q' | 'H';

export interface QRCodeBaseProps {
  /** What a scanner reads: a URL, a PIX payload, any text (encoded as UTF-8). */
  value: string;
  /**
   * The side of the square. Default 128. A number is design px, which follows
   * the type scale on the web; `px(N)` (see {@link BoxPx}) is that very px at
   * any text size, for a code inside a tile of a fixed size.
   */
  size?: number | BoxPx;
  /** Error correction. Default `M`. */
  level?: QRCodeLevel;
  /**
   * The light margin around the code, in modules. Default 0, as most QR
   * components draw it — the surface around the code is then the margin. The
   * spec asks for 4 on a busy background.
   */
  quietZone?: number;
  /** The accessible name, read instead of the payload (`"QR code to pay"`). */
  title?: string;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
