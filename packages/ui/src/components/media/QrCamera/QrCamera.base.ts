import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `QrCamera` RENDERERS HONOUR. No MUI, no DOM and no
 * react-native: this file ships in both declaration outputs.
 */

/**
 * Why the camera is not running. Five VALUES rather than five sentences: the
 * fault is a fact about the device, and the sentence that explains it is the
 * host's, in the host's words.
 *
 * - `unsupported` — no camera API here: an insecure origin (plain http) or a
 *   browser without `getUserMedia`. Asked BEFORE any prompt, so nobody is told
 *   they refused a camera they were never offered.
 * - `denied` — the person (or a policy) refused the permission.
 * - `missing` — the device has no camera that matches.
 * - `busy` — another app holds the camera, or the hardware failed to start.
 * - `failed` — anything else.
 */
export type CameraFault = 'unsupported' | 'denied' | 'missing' | 'busy' | 'failed';

/**
 * Every format a host may ask for, spelled as the Barcode Detection API spells
 * it, so the native detector and the WASM fallback take one list on the web.
 * Each name also has an `expo-camera` type, which the native renderer maps it to.
 *
 * - `qr_code` — the QR.
 * - `ean_13`, `ean_8`, `upc_a`, `upc_e` — what is printed on a retail product.
 * - `code_128` — a printed card or ticket strip (a comanda, a label printer's
 *   output). No preset carries it: a host that reads one names it.
 */
export const SCAN_FORMATS = ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const;

/** One of {@link SCAN_FORMATS}. */
export type ScanFormat = (typeof SCAN_FORMATS)[number];

/** QR alone: what a scanner that only ever sees a QR asks for. The default. */
export const QR_ONLY: readonly ScanFormat[] = ['qr_code'];

/**
 * What is printed on a retail product, plus the QR a shop may print for it.
 * `upc_a` and `upc_e` ride along with the EANs: the same symbology at other
 * widths, read for free.
 */
export const PRODUCT_CODE_FORMATS: readonly ScanFormat[] = ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e'];

/**
 * Does this ask need anything beyond a QR? It decides the aim frame's shape,
 * and on the web what the lens is asked for and which pixels are decoded.
 */
export const needsOneDimensional = (formats: readonly ScanFormat[]): boolean =>
  formats.some((format) => format !== 'qr_code');

/**
 * The pane's colours. The pane is dark whatever the page's mode: a code held up
 * to a lens reads best on a dark surround. A host passes its own roles; the
 * defaults are plain black and white.
 */
export interface QrCameraPalette {
  /** Behind the preview, and the whole pane while there is no picture. */
  ground: string;
  /** The aim frame while the camera is live. */
  aim: string;
  /** The aim frame while the camera is starting. */
  aimIdle: string;
  /** Over the preview outside the aim frame. */
  veil: string;
  /** Inside the aim frame while `found` is set. */
  wash: string;
}

/**
 * The defaults: white on black, the waiting frame white at 35% over black, the
 * veil black at 45% and the found wash white at 14%.
 */
export const DEFAULT_QR_CAMERA_PALETTE: QrCameraPalette = {
  ground: '#000000',
  aim: '#FFFFFF',
  aimIdle: '#595959',
  veil: 'rgba(0, 0, 0, 0.45)',
  wash: 'rgba(255, 255, 255, 0.14)',
};

export interface QrCameraBaseProps {
  /** The camera runs while `true`. Going `false` stops it and turns the lens off. */
  active: boolean;
  /** What the host can act on. Defaults to {@link QR_ONLY}; {@link PRODUCT_CODE_FORMATS} adds the 1D codes. */
  formats?: readonly ScanFormat[];
  /**
   * Each decoded text, untrusted (anyone can print a code). The camera keeps
   * reading after a read, so a code the host refuses does not end the scan;
   * the same code in shot is handed over again on later frames.
   */
  onRead: (text: string) => void;
  /** Why there is no picture. The lens is already off when this is called. */
  onFault?: (fault: CameraFault) => void;
  /** `true` once frames are being read, `false` when the camera stops. */
  onLive?: (live: boolean) => void;
  /**
   * Stop after the first read: the lens goes off with it, until `active` goes
   * `false` and back to `true`. Off by default.
   */
  once?: boolean;
  /**
   * A square aim frame at this share of the pane's SHORTER side. Ignored for a
   * 1D ask. Absent, the frame is 64% of the pane's width, at most 260px (a 1D
   * frame: 88%, at most 400px).
   */
  aimRatio?: number;
  /** A code was found: the aim frame fills with the palette's `wash`. */
  found?: boolean;
  /** The pane's colours; a partial palette is merged over the defaults. */
  palette?: Partial<QrCameraPalette>;
  /** Drawn over the preview, filling the pane (a bar, a way out). */
  children?: ReactNode;
  /** Hung inside the aim frame (a verdict). While set, assistive tech reads the frame. */
  aimChildren?: ReactNode;
  /**
   * Drawn under the aim frame, inside the pane, centred across it (a verdict
   * longer than the frame). Where the pane has no room under the frame, it
   * rides up over the frame's lower edge instead of being cut by the pane: the
   * slot never shrinks or clips what it holds. Gone with the frame on a fault.
   */
  belowAim?: ReactNode;
  /** The pane's test id; the preview is `<id>-video` and the aim frame `<id>-reticle`. */
  dataTestId?: string;
}

/** The palette with the host's roles laid over the defaults. */
export function resolvePalette(palette: Partial<QrCameraPalette> | undefined): QrCameraPalette {
  return { ...DEFAULT_QR_CAMERA_PALETTE, ...palette };
}
