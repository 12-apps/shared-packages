import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The ponyfill, stubbed at the module boundary.
 *
 * `./wasm-decoder` is what `./decode` dynamically imports, and the real one
 * downloads and compiles a megabyte of ZXing. What matters here is only WHICH
 * of the two decoders a device ends up with.
 */
const ponyfill = vi.hoisted(() => ({
  supported: [] as string[],
  detected: null as string | null,
}));

vi.mock("../wasm-decoder", () => ({
  ponyfillBarcodeDetector: async () => {
    class PonyfillDetector {
      static getSupportedFormats = async () => ponyfill.supported;
      detect = async () => (ponyfill.detected === null ? [] : [{ rawValue: ponyfill.detected }]);
    }
    return PonyfillDetector;
  },
}));

import { createQrDecoder, PRODUCT_CODE_FORMATS, QR_ONLY, SCAN_FORMATS } from "../decode";

/**
 * Which decoder a scanner gets, and what it asks the device for (FUT-2114).
 *
 * Two properties are worth a test here, and both are invisible at runtime:
 *
 * 1. **The mesa and the admin's Retirar scanner are unchanged.** They pass no
 *    formats, so they must still ask for `qr_code` alone and must never reach
 *    for a 1D decoder. A regression here is not a crash — it is a slower camera
 *    and a WASM download on a screen that can only ever see a QR.
 * 2. **The native probe is an INTERSECTION.** Detectors ship subsets of the
 *    format list, and the old code demanded its one format. Demanding five
 *    would refuse a device for missing any single one, taking the camera away
 *    from a phone that scans perfectly well today.
 */

interface FakeDetector {
  formats: string[];
}

/**
 * One mutable container rather than three reassigned bindings: the lint gate
 * reads a module-scope `let` a test writes to as shared state, and it is right
 * to — the properties here are reset wholesale in `beforeEach`, which is what
 * keeps each case independent of the order it ran in.
 */
const stub = {
  constructed: [] as FakeDetector[],
  supported: [] as string[],
  detected: null as string | null,
};

class FakeBarcodeDetector {
  constructor(init: { formats: string[] }) {
    stub.constructed.push({ formats: init.formats });
  }
  static getSupportedFormats(): Promise<string[]> {
    return Promise.resolve(stub.supported);
  }
  detect(): Promise<{ rawValue: string }[]> {
    return Promise.resolve(stub.detected === null ? [] : [{ rawValue: stub.detected }]);
  }
}

/**
 * Put the fake detector where `decode.ts` looks for the platform's own.
 *
 * `vi.stubGlobal` rather than an injected seam, because the thing under test IS
 * the probe of a global: a decoder that took its constructor as a parameter
 * would not be testing what ships. `unstubAllGlobals` in `afterEach` is what
 * keeps it from leaking.
 */
function installNative(formats: string[], detected: string | null = null): void {
  stub.supported = formats;
  stub.detected = detected;
  vi.stubGlobal("BarcodeDetector", FakeBarcodeDetector);
}

/** A frame the decoder can be handed; its pixels are never read on this path. */
const frame = { data: new Uint8ClampedArray(4), width: 1, height: 1 } as unknown as ImageData;

/** Arm the stubbed ponyfill: it reads everything, and finds `detected`. */
function installPonyfill(detected: string): void {
  ponyfill.supported = [...SCAN_FORMATS];
  ponyfill.detected = detected;
}

beforeEach(() => {
  stub.constructed = [];
  stub.supported = [];
  stub.detected = null;
  ponyfill.supported = [];
  ponyfill.detected = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createQrDecoder — what it asks the device for", () => {
  it("asks for QR alone when the caller names nothing", async () => {
    installNative(["qr_code", "ean_13", "upc_a"]);

    await createQrDecoder();

    // The mesa scanner's ask. Widening this silently would put a 1D decode on
    // every frame of a flow that can only ever see a table sticker.
    expect(stub.constructed).toEqual([{ formats: ["qr_code"] }]);
  });

  it("asks for QR alone for an explicit QR_ONLY caller", async () => {
    installNative(["qr_code", "ean_13"]);

    await createQrDecoder(QR_ONLY);

    expect(stub.constructed).toEqual([{ formats: ["qr_code"] }]);
  });

  it("asks for the product formats when the market's shelf scans", async () => {
    installNative(["qr_code", "ean_13", "ean_8", "upc_a", "upc_e"]);

    await createQrDecoder(PRODUCT_CODE_FORMATS);

    expect(stub.constructed[0]?.formats).toEqual(["qr_code", "ean_13", "ean_8", "upc_a", "upc_e"]);
  });

  it("asks for Code 128 by its Barcode Detection API name", async () => {
    // A printed comanda card is a Code 128 strip (FUT-7625).
    installNative(["qr_code", "code_128"]);

    await createQrDecoder(["qr_code", "code_128"]);

    expect(stub.constructed[0]?.formats).toEqual(["qr_code", "code_128"]);
  });

  it("reads a Code 128 card through the ponyfill where the native detector is QR-only", async () => {
    installNative(["qr_code"]);
    installPonyfill("1001");

    const decode = await createQrDecoder(["qr_code", "code_128"]);

    await expect(decode(frame)).resolves.toBe("1001");
  });

  it("INTERSECTS with what the device supports rather than demanding all of it", async () => {
    // A real shape: a build that does QR and EAN-13 but not UPC-E. The old
    // probe would have refused the device outright and fallen through to a
    // decoder that cannot read a barcode at all.
    installNative(["qr_code", "ean_13"]);

    await createQrDecoder(PRODUCT_CODE_FORMATS);

    expect(stub.constructed[0]?.formats).toEqual(["qr_code", "ean_13"]);
  });

  it("keeps QR working on a device that supports only QR", async () => {
    installNative(["qr_code"]);

    await createQrDecoder(QR_ONLY);

    expect(stub.constructed[0]?.formats).toEqual(["qr_code"]);
  });

  it("does not let a QR-only detector take the barcode reader away", async () => {
    // Chrome on macOS: `BarcodeDetector` exists and is backed by a QR-only
    // `CIDetector`. The intersection leaves a truthy decoder for `qr_code`
    // alone, which used to END the search — and the ponyfill sitting in the
    // same bundle, which reads the can perfectly well, was never reached
    // (FUT-2117). The viewfinder opened, looked alive, and read nothing.
    installNative(["qr_code"]);
    installPonyfill("7894900010015");

    const decode = await createQrDecoder(PRODUCT_CODE_FORMATS);

    await expect(decode(frame)).resolves.toBe("7894900010015");
  });

  it("still prefers the native detector when it covers a 1D format", async () => {
    // The ponyfill is a ~1 MB WASM download and a compile on a phone. A
    // detector that reads EAN-13 in the OS is both faster and free.
    installNative(["qr_code", "ean_13"], "7891910000197");
    installPonyfill("never asked");

    const decode = await createQrDecoder(PRODUCT_CODE_FORMATS);

    await expect(decode(frame)).resolves.toBe("7891910000197");
  });

  it("reads the value the detector found", async () => {
    installNative(["qr_code", "ean_13"], "7894900010015");

    const decode = await createQrDecoder(PRODUCT_CODE_FORMATS);

    await expect(decode(frame)).resolves.toBe("7894900010015");
  });

  it("answers null for a frame with nothing in it", async () => {
    installNative(["qr_code"]);

    const decode = await createQrDecoder();

    await expect(decode(frame)).resolves.toBeNull();
  });

  it("falls back when the device supports none of what was asked", async () => {
    // A detector that exists but does only `pdf417`. Constructing it with a
    // format it does not support throws at DETECT time, not at construction —
    // which is why the support list is read first.
    installNative(["pdf417"]);

    await createQrDecoder(QR_ONLY);

    expect(stub.constructed).toEqual([]);
  });
});
