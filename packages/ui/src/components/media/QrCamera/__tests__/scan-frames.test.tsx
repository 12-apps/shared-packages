/**
 * WHICH PIXELS the decoder is handed, and why it is not one answer (FUT-2259).
 *
 * The scanner shipped reading every frame the same way: the whole picture,
 * scaled down to a 480-pixel long edge. That is right for a QR and fatal for a
 * barcode — an EAN-13's narrowest bar is ONE module wide, so a resample that
 * merges two neighbouring bars into a grey column has destroyed the symbol.
 * Driven against a synthetic camera in a real browser, a sharp EAN-13 filling
 * 30% of the frame was never found in twelve seconds; at the sensor's own
 * resolution the same code reads from 12%.
 *
 * So the assertions here are about GEOMETRY, not about decoding: what rectangle
 * of the video is copied, and at what size. A decode test would pass against a
 * 40x22 thumbnail of a barcode, which is the bug.
 */
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PRODUCT_CODE_FORMATS, QR_ONLY, type ScanFormat } from "../decode";
import { useQrCamera } from "../use-qr-camera";

/** The decoder is stubbed: this file is about the frame, not the reader. */
const stub = vi.hoisted(() => ({
  decode: vi.fn<(frame: ImageData) => Promise<string | null>>(async () => null),
}));

vi.mock("../decode", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../decode")>()),
  createQrDecoder: vi.fn(async () => stub.decode),
}));

/** One `drawImage` — the source rectangle, and the size it was drawn at. */
interface Copied {
  sy: number;
  sh: number;
  dw: number;
  dh: number;
}

/**
 * One container, replaced wholesale in `beforeEach` and read through
 * {@link copies} — the flakiness lane refuses a module-scope array a test body
 * touches directly, and it is right to: a suite that shares one grows results
 * that depend on the order it ran in.
 */
const capture = { copies: [] as Copied[] };

/** Every `drawImage` this test has seen, newest last. */
const copies = (): readonly Copied[] => capture.copies;

/** The stream a 1080p rear camera would give. */
const STREAM = { width: 1920, height: 1080 };

function Probe({ formats }: { formats: readonly ScanFormat[] }) {
  const { videoRef, live } = useQrCamera(true, () => {}, formats);
  return <video ref={videoRef} data-live={live ? "yes" : "no"} />;
}

function stubCanvas(): void {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => ({
      drawImage: (
        _video: unknown,
        _sx: number,
        sy: number,
        _sw: number,
        sh: number,
        _dx: number,
        _dy: number,
        dw: number,
        dh: number,
      ) => {
        capture.copies.push({ sy, sh, dw, dh });
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
    }),
  });
}

beforeEach(() => {
  capture.copies = [];
  stub.decode.mockReset();
  stub.decode.mockResolvedValue(null);
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: () => {} }] }) as unknown as MediaStream),
    },
  });
  Object.defineProperty(HTMLVideoElement.prototype, "play", {
    configurable: true,
    value: vi.fn(async () => undefined),
  });
  Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", {
    configurable: true,
    get: () => STREAM.width,
  });
  Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", {
    configurable: true,
    get: () => STREAM.height,
  });
  stubCanvas();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const asked = () => navigator.mediaDevices.getUserMedia as unknown as ReturnType<typeof vi.fn>;

describe("what the lens is asked for", () => {
  it("names a resolution for a 1D ask, because the default cannot carry bars", async () => {
    render(<Probe formats={PRODUCT_CODE_FORMATS} />);
    await waitFor(() => expect(asked()).toHaveBeenCalled());
    // `ideal`, never `exact`: a camera that cannot manage 1080p should open at
    // whatever it has, not reject with OverconstrainedError.
    expect(asked().mock.calls[0]?.[0]).toMatchObject({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  });

  it("leaves a QR ask exactly as it was — no resolution named", async () => {
    render(<Probe formats={QR_ONLY} />);
    await waitFor(() => expect(asked()).toHaveBeenCalled());
    const constraints = asked().mock.calls[0]?.[0] as { video: Record<string, unknown> };
    expect(constraints.video).toEqual({ facingMode: { ideal: "environment" } });
  });
});

describe("the frames a tick is decoded from", () => {
  it("gives a QR ask one frame, the whole picture at a 480 long edge", async () => {
    render(<Probe formats={QR_ONLY} />);
    await waitFor(() => expect(copies().length).toBeGreaterThan(0), { timeout: 3000 });
    // Every copy is the same one: the full height, scaled to 480x270.
    expect(copies().every((c) => c.sy === 0 && c.sh === STREAM.height)).toBe(true);
    expect(copies()[0]).toMatchObject({ dw: 480, dh: 270 });
  });

  it("gives a 1D ask a second frame: a centred band at the sensor's own width", async () => {
    render(<Probe formats={PRODUCT_CODE_FORMATS} />);
    await waitFor(() => expect(copies().length).toBeGreaterThan(1), { timeout: 3000 });
    const [whole, band] = copies();
    // The whole-frame pass is untouched — it is what reads a shelf QR held
    // close, which a band-only frame stopped finding.
    expect(whole).toMatchObject({ sy: 0, sh: STREAM.height, dw: 480, dh: 270 });
    // The band is NOT scaled: every column of the sensor survives, which is the
    // only thing that makes a bar a bar.
    expect(band?.dw).toBe(STREAM.width);
    expect(band?.dh).toBe(band?.sh);
    // …and it is a band, taken from the middle where the reticle is.
    expect(band?.sh).toBeLessThan(STREAM.height);
    expect(band?.sy).toBe(Math.round((STREAM.height - (band?.sh ?? 0)) / 2));
  });

  it("stops at the first frame that reads, rather than decoding both", async () => {
    stub.decode.mockResolvedValue("7894900010015");
    render(<Probe formats={PRODUCT_CODE_FORMATS} />);
    await waitFor(() => expect(stub.decode).toHaveBeenCalled(), { timeout: 3000 });
    // One copy per tick while the first pass keeps answering.
    expect(copies().every((c) => c.dw === 480)).toBe(true);
  });
});

describe("a decoder that throws", () => {
  it("does not end the session — the next frame is still read", async () => {
    const seen: string[] = [];
    stub.decode.mockRejectedValueOnce(new Error("wasm failed to instantiate"));
    stub.decode.mockResolvedValue("7894900010015");
    render(
      <ProbeWithText
        formats={QR_ONLY}
        onText={(text) => {
          seen.push(text);
        }}
      />,
    );
    // Without the guard the rejection propagates out of the tick, `loop` is
    // never scheduled again, and the viewfinder shows a live picture that
    // nothing is looking at — which is indistinguishable, to the shopper, from
    // a code that will not read.
    await waitFor(() => expect(seen).toContain("7894900010015"), { timeout: 4000 });
  });
});

function ProbeWithText({
  formats,
  onText,
}: {
  formats: readonly ScanFormat[];
  onText: (text: string) => void;
}) {
  const { videoRef } = useQrCamera(true, onText, formats);
  return <video ref={videoRef} />;
}
