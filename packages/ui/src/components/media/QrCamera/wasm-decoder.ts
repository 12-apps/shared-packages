/**
 * The 1D decoder, for a browser with no `BarcodeDetector` (FUT-2114).
 *
 * In practice that means **iOS Safari**, a large share of the phones that will
 * ever be held up to a barcode. So this is not a nicety for completeness:
 * without it, reading the barcode on a product is a feature half the people
 * holding one do not have.
 *
 * `barcode-detector/pure` is a ponyfill — it exports a `BarcodeDetector` class
 * with the platform's own shape (a static `getSupportedFormats`, an instance
 * `detect`) and installs nothing on `globalThis`. That is why `./decode` can
 * hand it to the same `decoderFrom` it hands the native constructor: the two
 * paths differ in where the class came from and in nothing else, so the
 * intersection logic, the format list and the frame handling cannot drift
 * between an Android phone and an iPhone.
 *
 * ## The `.wasm` is the HOST's, served from its own origin
 *
 * `zxing-wasm` defaults to fetching its binary from `fastly.jsdelivr.net`.
 * Three things are wrong with letting it:
 *
 * 1. It is a **remote asset** on a third party's CDN.
 * 2. An installable app with a weak signal would have the scanner fail on that
 *    CDN rather than on its own origin.
 * 3. It puts a party nobody here controls in the path of whatever the scan is for.
 *
 * `?url` makes the HOST's bundler (Vite) emit the binary as an asset of the app
 * doing the building, and `setZXingModuleOverrides` points the loader at it.
 * The specifier is left external in this package's build, so it reaches the
 * host's bundler as written.
 *
 * That `?url` import is DYNAMIC, and it has to be. As a static import it puts
 * `zxing-wasm` on the host's critical path, because Vite hoists the asset's URL
 * into the entry chunk even though the 1 MB binary itself is not fetched until
 * something asks for it. Awaiting it here keeps the module out of the
 * first-paint graph.
 */

import type { BarcodeDetectorCtor } from './decode';

/**
 * The ponyfilled constructor, wired to our own copy of the binary.
 *
 * Cached because a second call would re-run the module's side effect for
 * nothing; the class itself is a singleton and the override is global to it.
 * A scanning session that closes and reopens does not re-download or
 * re-compile.
 */
let cached: BarcodeDetectorCtor | null = null;

export async function ponyfillBarcodeDetector(): Promise<BarcodeDetectorCtor> {
  if (cached) return cached;
  const [{ BarcodeDetector, setZXingModuleOverrides }, wasm] = await Promise.all([
    import('barcode-detector/pure'),
    // `./wasm-asset.d.ts` declares what the `?url` suffix produces: a string.
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  const zxingWasmUrl = wasm.default;
  // Before the first `detect`, and idempotent: the loader reads it when it
  // instantiates, which has not happened yet at this point.
  setZXingModuleOverrides({ locateFile: () => zxingWasmUrl });
  // A PLAIN assignment, and that is the whole of FUT-2118: the ponyfill's own
  // declared class is compared against `BarcodeDetectorCtor` here, so the day
  // `barcode-detector` changes `detect` or its constructor options this line
  // goes red in CI instead of on a phone pointed at a can. It used to read
  // `as unknown as`, which checked nothing.
  cached = BarcodeDetector;
  return cached;
}
