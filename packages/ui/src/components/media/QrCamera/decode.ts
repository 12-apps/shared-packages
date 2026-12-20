/**
 * Turning a camera frame into the text a code carries (FUT-852, widened to 1D
 * in FUT-2114, moved into `@12-apps/ui` in FUT-6993).
 *
 * Two implementations, because there is no one way that works:
 *
 * - **`BarcodeDetector`**, the platform's own. Chrome and Edge have it,
 *   including on Android. It decodes on a background thread with the OS's own
 *   detector, so it is both faster and cheaper than anything shipped in JS.
 * - **a JS/WASM decoder**, lazily imported, for everyone else. WebKit has never
 *   shipped the Shape Detection API and Firefox has not either, so on **iOS
 *   Safari the fallback is not a fallback — it is the whole feature**.
 *
 * The import is deferred to the moment a fallback is actually chosen, so the
 * majority who never need one never download it, and nobody pays for it just
 * by opening a screen that happens to offer a scanner.
 *
 * ## Why the caller names its formats
 *
 * A sticker on a counter is a QR. A can of soda is an EAN-13. Both are read
 * through this module, and they are NOT the same ask:
 *
 * - QR-only is served by `jsqr`, ~14 KB, and by every native detector there is.
 * - 1D needs ZXing's WASM, which is a bigger download and a WASM compile on a
 *   phone. Asking for it on a screen that will only ever see a QR spends that
 *   on nothing.
 *
 * So {@link createQrDecoder} takes the formats the CALLER can act on, and
 * defaults to QR alone. A scanner that passes nothing is unaffected by another
 * learning to read a barcode; one that asks for {@link PRODUCT_CODE_FORMATS}
 * pays for what it uses.
 */

import { needsOneDimensional, QR_ONLY, type ScanFormat } from './QrCamera.base';

export { needsOneDimensional, PRODUCT_CODE_FORMATS, QR_ONLY, SCAN_FORMATS, type ScanFormat } from './QrCamera.base';

/** The one shape every decoder is wrapped into. `null` means "no code here". */
export type QrDecoder = (frame: ImageData) => Promise<string | null>;

/**
 * `BarcodeDetector` as much of it as this file uses.
 *
 * Hand-declared because TypeScript's DOM lib does not carry the Shape
 * Detection API. Narrow on purpose — the alternative is `any`, which the repo
 * does not allow and which would hide the day the shape changes.
 *
 * ## It is declared so the PONYFILL satisfies it (FUT-2118)
 *
 * `./wasm-decoder` used to reach the ponyfill's class into this type through
 * `as unknown as`, which is the one escape the repo's `no-any` rule does not
 * catch — and it meant the published shape of `barcode-detector/pure` was never
 * compared against anything. A changed `detect` or a changed constructor
 * option went red on a phone pointed at a can, not in CI.
 *
 * So every member below is written to be SATISFIED by what that package
 * declares, and the assignment there is now a plain one the compiler checks:
 *
 * - `formats` is {@link ScanFormat}, not `string`. The ponyfill's constructor
 *   takes its own `BarcodeFormat` union, and `string[]` is not assignable to a
 *   union of literals — this was the member that forced the cast. Every
 *   `ScanFormat` is one of that union's names, which is the point of spelling
 *   them the way the API spells them.
 * - the argument is OPTIONAL in the ponyfill and required here, which is the
 *   safe direction: a caller that always passes formats can use a class that
 *   would have defaulted them.
 * - `getSupportedFormats` stays `readonly string[]`: the ponyfill returns its
 *   own narrower union, and a supported-format list is only ever read into a
 *   `Set` and probed.
 * - `detect` takes an `ImageData` frame, which is one member of the wider
 *   `ImageBitmapSourceWebCodecs` the ponyfill accepts.
 */
interface DetectedBarcode {
  rawValue: string;
}

export interface BarcodeDetectorLike {
  detect(source: ImageData): Promise<DetectedBarcode[]>;
}

export interface BarcodeDetectorCtor {
  new (init: { formats: ScanFormat[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<readonly string[]>;
}

function nativeCtor(): BarcodeDetectorCtor | undefined {
  return (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
}

/**
 * Wrap a detector class into the one decoder shape, for the formats it actually
 * supports — or `null` when it supports none of them.
 *
 * **The intersection is the whole point, and it changed with FUT-2114.** The
 * probe used to demand `qr_code` and construct with exactly that. Asking the
 * same way for five formats would refuse a device outright for missing any one
 * of them, so an Android build that reads QR and EAN-13 but not UPC-E — a real
 * shape, since detectors ship subsets — would lose the camera it has today.
 *
 * Constructing with an unsupported format throws at DETECT time rather than at
 * construction, which is why the support list is read first: the alternative is
 * a viewfinder that opens, looks alive, and never finds anything.
 */
async function decoderFrom(
  Ctor: BarcodeDetectorCtor,
  formats: readonly ScanFormat[],
): Promise<Wrapped | null> {
  try {
    const supported = new Set(await Ctor.getSupportedFormats());
    const usable = formats.filter((format) => supported.has(format));
    if (usable.length === 0) return null;
    const detector = new Ctor({ formats: [...usable] });
    return {
      usable,
      decode: async (frame) => {
        const found = await detector.detect(frame);
        return found[0]?.rawValue ?? null;
      },
    };
  } catch {
    return null;
  }
}

/**
 * A decoder and the formats it actually ended up covering.
 *
 * The second half is what {@link createQrDecoder} needs to tell "this device
 * reads barcodes" from "this device reads the QR and nothing else" — the two
 * are the same truthy decoder otherwise (FUT-2117).
 */
interface Wrapped {
  decode: QrDecoder;
  usable: readonly ScanFormat[];
}

/** The native detector, if it is there AND does something we asked for. */
async function nativeDecoder(formats: readonly ScanFormat[]): Promise<Wrapped | null> {
  const Ctor = nativeCtor();
  return Ctor ? decoderFrom(Ctor, formats) : null;
}

/**
 * jsQR — the QR-only fallback, downloaded only once somebody without the native
 * detector scans a QR.
 *
 * Kept as its own path rather than folded into the WASM one because it is an
 * order of magnitude smaller, and the scanners that only ever see a QR are the
 * majority of the scanners here.
 */
async function jsQrDecoder(): Promise<QrDecoder> {
  const { default: jsQR } = await import("jsqr");
  return async (frame) => {
    // `dontInvert`: a printed code is dark-on-light, and asking jsQR to
    // also try the inverse doubles the work on every frame that finds nothing
    // — which, while somebody is still aiming, is all of them.
    const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
    return found?.data ?? null;
  };
}

/**
 * The WASM fallback, for a 1D ask on a browser with no native detector — which
 * in practice means **somebody on an iPhone, holding a can up to the lens**.
 *
 * Its module is separate and imported here rather than at the top, because it
 * carries the `?url` reference that pulls ZXing's `.wasm` into the app's own
 * bundle; a static import would put that asset in every build that touches this
 * file, including the ones that never scan anything.
 *
 * A failure to load DEGRADES to jsQR rather than throwing. The person then has
 * a working QR scanner and a barcode that will not read, which is exactly what
 * they had before this feature — a strictly better outcome than a viewfinder
 * that crashes the page.
 */
async function wasmDecoder(formats: readonly ScanFormat[]): Promise<QrDecoder | null> {
  try {
    const { ponyfillBarcodeDetector } = await import('./wasm-decoder');
    const wrapped = await decoderFrom(await ponyfillBarcodeDetector(), formats);
    return wrapped?.decode ?? null;
  } catch {
    return null;
  }
}

/**
 * Pick a decoder for this browser and this ask.
 *
 * Called once per scanning session rather than per frame: the native support
 * probe is async, and doing it inside the loop would put a promise between the
 * camera and every frame it produces.
 *
 * The order is native → WASM (only if 1D was asked for) → jsQR. jsQR is last
 * and unconditional so that every caller ends up with SOMETHING that reads a
 * QR: a 1D ask whose WASM failed to load still scans the shelf label.
 */
export async function createQrDecoder(
  formats: readonly ScanFormat[] = QR_ONLY,
): Promise<QrDecoder> {
  const wantsOneDimensional = needsOneDimensional(formats);
  const native = await nativeDecoder(formats);
  // A native detector that covers the QR and NONE of the 1D formats asked for
  // must NOT win (FUT-2117). It is truthy, so it used to end the search — and
  // the ponyfill sitting in the same bundle, which reads the can perfectly
  // well, was never reached. Chrome on macOS is that shape: Shape Detection
  // there is backed by a QR-only `CIDetector`. The person got a viewfinder
  // that opened, looked alive, and could not read a barcode.
  const nativeReadsBars = native !== null && needsOneDimensional(native.usable);
  if (native && (!wantsOneDimensional || nativeReadsBars)) return native.decode;
  if (wantsOneDimensional) {
    const wasm = await wasmDecoder(formats);
    if (wasm) return wasm;
  }
  // The WASM did not load. A native QR decoder is still better than
  // downloading jsQR to do the same job, so it is preferred over the last
  // resort rather than discarded.
  return native?.decode ?? (await jsQrDecoder());
}
