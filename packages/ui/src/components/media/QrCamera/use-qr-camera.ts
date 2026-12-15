/**
 * The camera half of any scanner on the web (FUT-852, moved into `@12-apps/ui`
 * in FUT-6993): open it, read frames, stop it.
 *
 * Its own module because a camera has a lifecycle and a component has a render,
 * and mixing the two is how a scanner ends up leaving the lens on. Every exit
 * from this hook — closing the sheet, unmounting, a failure part-way through
 * `getUserMedia`, a decoder that fails to load — goes through the same
 * teardown, so the phone's camera indicator goes out when the person expects it to.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import { createQrDecoder, needsOneDimensional, QR_ONLY, type QrDecoder, type ScanFormat } from './decode';
import type { CameraFault } from './QrCamera.base';

export type { CameraFault } from './QrCamera.base';

/** How often a frame is decoded. Fast enough to feel instant, slow enough to
 * leave the phone cool: a QR in frame is found within a tick or two, and the
 * ticks before that are all spent on a picture of a tablecloth. */
const FRAME_INTERVAL_MS = 200;

/**
 * The longest edge handed to a QR-ONLY decoder.
 *
 * A modern rear camera streams 1080p or better; decoding that costs several
 * times what it costs at this size and finds nothing extra, because a QR being
 * scanned fills a good part of the frame by the time somebody is aiming at it.
 */
const MAX_FRAME_EDGE = 480;

/**
 * What a 1D ask gets instead, and why it cannot be the same number (FUT-2259).
 *
 * A QR survives being shrunk. It is a 2D grid with error correction and square
 * modules, so halving the pixels halves each module in both directions and the
 * reader still finds its three finder patterns. **An EAN-13 does not.** Its 95
 * modules lie along ONE axis, the narrowest bar is a single module wide, and a
 * resample that smears two neighbouring bars into one grey column has destroyed
 * the only thing the symbol carries.
 *
 * Measured against `zxing-wasm`, on a synthetic EAN-13 rendered at the exact
 * sizes this hook produces: at a 480-pixel long edge the code must fill **half
 * the frame's width** before it reads at all — roughly five centimetres from
 * the lens, which is inside the minimum focus distance of most phones, so in
 * practice it never read. Read at the sensor's own resolution, the same code
 * decodes from 12% of the frame: a pack of chewing gum at arm's length.
 * `scripts/scan-camera-harness.mjs` is that measurement, committed — it drives
 * this hook from a Chromium fake camera, so the number can be re-run rather
 * than believed.
 *
 * So a 1D frame is NOT scaled down. Cost is bounded by taking fewer ROWS — a
 * band through the middle — because a bar is uniform down its length and the
 * rows past the first few only confirm what has already been read. This budget
 * buys a full-width band about a third of the height of a 1080p frame, which
 * decodes in ~11 ms: cheaper than the whole frame and sharper than any scaled
 * version of it.
 */
const ONE_D_FRAME_PIXELS = 640_000;

/**
 * The widest a 1D frame is read at.
 *
 * Past this a band would be one or two rows tall to stay inside the budget,
 * which is worse than scaling: a 4K stream still leaves ~10 pixels per module
 * at 1920, and several rows is what lets the reader try more than one line
 * through a code held at a slight angle.
 */
const MAX_ONE_D_WIDTH = 1920;

/** A `getUserMedia` rejection, read as something worth telling the reader. */
function faultFor(error: unknown): CameraFault {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'failed';
}

/**
 * `facingMode` rather than a device id: the code is in front of them, not on
 * them.
 *
 * A 1D ask also NAMES a resolution, and only a 1D ask (FUT-2259). Left to
 * itself iOS Safari hands out 640x480, which is about two pixels per module for
 * an EAN-13 held at a normal distance and reads as a scanner that simply does
 * not work. `ideal` rather than `exact`, so a camera that cannot manage it
 * still opens at whatever it has instead of rejecting with
 * `OverconstrainedError` — a scanner that degrades is worth more than one that
 * says there is no camera.
 */
async function openCamera(oneDimensional: boolean): Promise<MediaStream> {
  const video: MediaTrackConstraints = { facingMode: { ideal: 'environment' } };
  if (oneDimensional) {
    video.width = { ideal: MAX_ONE_D_WIDTH };
    video.height = { ideal: 1080 };
  }
  return navigator.mediaDevices.getUserMedia({ video, audio: false });
}

function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** Which rows of the video to read, and what size to read them at. */
interface FramePlan {
  /** The first source row, and how many — a band, or the whole frame. */
  sy: number;
  sh: number;
  /** What that band is drawn at. Equal to the source unless it was scaled. */
  dw: number;
  dh: number;
}

/** A QR ask: the whole frame, scaled hard. Unchanged since FUT-852. */
function qrPlan(width: number, height: number): FramePlan {
  const scale = Math.min(1, MAX_FRAME_EDGE / Math.max(width, height));
  return { sy: 0, sh: height, dw: Math.round(width * scale), dh: Math.round(height * scale) };
}

/**
 * A 1D ask: a full-width band through the middle, at the sensor's resolution.
 *
 * Centred because that is where the reticle is and where somebody aiming puts
 * the code. Full width because a 1D symbol is read ALONG the frame, so every
 * column matters and every row past a handful does not — see
 * {@link ONE_D_FRAME_PIXELS}.
 */
function barcodePlan(width: number, height: number): FramePlan {
  const scale = Math.min(1, MAX_ONE_D_WIDTH / width);
  const dw = Math.round(width * scale);
  const rows = Math.max(1, Math.round(ONE_D_FRAME_PIXELS / dw / scale));
  const sh = Math.min(height, rows);
  return { sy: Math.round((height - sh) / 2), sh, dw, dh: Math.max(1, Math.round(sh * scale)) };
}

/**
 * The frames one tick is decoded from, in the order they are tried.
 *
 * A QR ask has always had exactly one, and still does — a scanner that only
 * ever sees a QR is byte-for-byte what it was.
 *
 * A 1D ask needs TWO, and the reason is that the two symbologies want opposite
 * frames (FUT-2259). The band that makes an EAN-13 readable is a third of the
 * height, and a shelf QR held close is TALLER than that — cropping to the band
 * alone fixed the barcode by breaking the shelf label, which is the case that
 * already worked. Verified in a browser against a synthetic camera: a QR at
 * half the frame height stopped reading entirely.
 *
 * So the whole frame is read first, exactly as before, and the band only when
 * that found nothing. The extra pass costs a few milliseconds of a 200 ms tick
 * and buys back the path this feature must not regress.
 */
function framePasses(oneDimensional: boolean): Array<(width: number, height: number) => FramePlan> {
  return oneDimensional ? [qrPlan, barcodePlan] : [qrPlan];
}

/** The current frame, as this decoder wants it, or `null` before it has pixels. */
function grabFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  planFor: (width: number, height: number) => FramePlan,
): ImageData | null {
  const { videoWidth, videoHeight } = video;
  if (videoWidth === 0 || videoHeight === 0) return null;
  const { sy, sh, dw, dh } = planFor(videoWidth, videoHeight);
  if (canvas.width !== dw || canvas.height !== dh) {
    canvas.width = dw;
    canvas.height = dh;
  }
  // `willReadFrequently`: without it browsers keep the canvas on the GPU and
  // every `getImageData` pays a readback — five times a second, forever.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, 0, sy, videoWidth, sh, 0, 0, dw, dh);
  return context.getImageData(0, 0, dw, dh);
}

export interface QrCamera {
  /** Attach to the `<video>`; the hook fills it once permission is granted. */
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Why there is no picture, or `null` while things are fine. */
  fault: CameraFault | null;
  /** The stream is live and frames are being read. */
  live: boolean;
}

/** A frame to read and the canvas it is read through — one per pass. */
interface ScanPass {
  planFor: (width: number, height: number) => FramePlan;
  canvas: HTMLCanvasElement;
}

/**
 * One tick: try each pass in order, and stop at the first that reads.
 *
 * `isStopped` is a getter rather than a boolean because the session can be torn
 * down DURING the awaits here, and a stale copy would spend a decode on a
 * camera that has already been handed back.
 */
async function readCode(
  video: HTMLVideoElement,
  decode: QrDecoder,
  passes: readonly ScanPass[],
  isStopped: () => boolean,
): Promise<string | null> {
  for (const pass of passes) {
    const text = await readPass(video, pass, decode);
    if (text) return text;
    if (isStopped()) return null;
  }
  return null;
}

/**
 * One pass, and the reason it is wrapped.
 *
 * Nothing in a tick may end the SESSION. `zxing-wasm` instantiates its binary
 * on the first `detect`, so a decoder failure lands after the camera is already
 * live; and the frame grab has its own ways to throw — `getImageData` raises
 * `IndexSizeError` on a zero-height rectangle, which an extreme aspect ratio
 * can round its way to. Either one, uncaught, stops `loop` being scheduled
 * again and leaves a viewfinder showing a perfect picture that nothing is
 * looking at. Indistinguishable, from the shopper's side, from a code that will
 * not read — so the whole pass is guarded, not just the decode.
 */
async function readPass(
  video: HTMLVideoElement,
  pass: ScanPass,
  decode: QrDecoder,
): Promise<string | null> {
  try {
    const frame = grabFrame(video, pass.canvas, pass.planFor);
    return frame ? await decode(frame) : null;
  } catch {
    return null;
  }
}

/**
 * One scanning SESSION: open the lens, read frames, and hand back its teardown.
 *
 * Module scope rather than inside the effect, so `useQrCamera` stays a hook —
 * state, refs and one `useEffect` — instead of a hook wrapped around a camera
 * driver. Everything mutable belongs to THIS call, which is what makes the
 * returned teardown complete: `stopped` gates both the async start and the
 * frame loop, so every exit path — closing the sheet, unmounting, a failure
 * part-way through `getUserMedia` — goes through the same stop.
 */
function runScanSession(deps: {
  videoRef: RefObject<HTMLVideoElement | null>;
  report: RefObject<(text: string) => void>;
  wanted: RefObject<readonly ScanFormat[]>;
  setFault: (fault: CameraFault | null) => void;
  setLive: (live: boolean) => void;
}): () => void {
  const { videoRef, report, wanted, setFault, setLive } = deps;
  let stopped = false;
  let stream: MediaStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Read once, at the start of the session: the formats are what the CALLER
  // can act on, and they decide both what the lens is asked for and which
  // pixels the decoder is handed.
  const oneDimensional = needsOneDimensional(wanted.current);
  // Each pass keeps its OWN canvas. They are different sizes, and one canvas
  // resized twice a tick reallocates its backing store twice a tick.
  const passes = framePasses(oneDimensional).map((planFor) => ({
    planFor,
    canvas: document.createElement('canvas'),
  }));

  const loop = (decode: QrDecoder): void => {
    timer = setTimeout(() => {
      void (async () => {
        if (stopped) return;
        const video = videoRef.current;
        const text = video ? await readCode(video, decode, passes, () => stopped) : null;
        if (stopped) return;
        // Keeps reading either way. A decoded code is not necessarily a
        // USABLE one — a Wi-Fi QR on the same counter decodes perfectly — and
        // stopping on the first success would strand the person staring at a
        // frozen camera. The consumer ignores repeats of a code it has
        // already refused.
        if (text) report.current(text);
        loop(decode);
      })();
    }, FRAME_INTERVAL_MS);
  };

  void (async () => {
    // Held the moment it opens, not when both halves are ready: a decoder that
    // fails to load (a chunk that will not download) rejects the pair, and the
    // stream that opened beside it must still be stopped (FUT-6993).
    const opening = openCamera(oneDimensional);
    let ended = false;
    void opening.then(
      (opened) => {
        stream = opened;
        if (ended) stopStream(opened);
      },
      () => undefined,
    );
    try {
      const [opened, decode] = await Promise.all([opening, createQrDecoder(wanted.current)]);
      stream = opened;
      // Unmounted while the permission prompt was up: the stream still
      // arrives, and without this the lens stays on with nothing showing it.
      if (stopped) return stopStream(stream);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setFault(null);
      setLive(true);
      loop(decode);
    } catch (error) {
      ended = true;
      stopStream(stream);
      if (!stopped) setFault(faultFor(error));
    }
  })();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    stopStream(stream);
    setLive(false);
  };
}

/**
 * Run the camera while `active`, handing every decoded string to `onText`.
 *
 * `onText` is held in a ref rather than listed as a dependency: it is almost
 * always an inline arrow, and depending on it would tear the camera down and
 * ask for permission again on every render of the parent.
 */
export function useQrCamera(
  active: boolean,
  onText: (text: string) => void,
  /**
   * What this scanner can act on. Defaults to QR alone, so every caller that
   * predates the market's barcode reader keeps exactly the decoder it had —
   * and never downloads the 1D one. See `./decode` for why the ask, rather
   * than the device, decides.
   *
   * A ref rather than a dependency: callers pass an array literal or a module
   * constant, and listing it would tear the camera down and reopen it on every
   * render for the ones who pass a literal.
   */
  formats: readonly ScanFormat[] = QR_ONLY,
): QrCamera {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const report = useRef(onText);
  report.current = onText;
  const wanted = useRef(formats);
  wanted.current = formats;
  const [fault, setFault] = useState<CameraFault | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    // `isSecureContext` is the same gate `getUserMedia` applies, asked before
    // the prompt rather than after: on plain http the call rejects with a
    // permission error, which would tell the person they blocked a camera they
    // were never offered.
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setFault('unsupported');
      return undefined;
    }
    return runScanSession({ videoRef, report, wanted, setFault, setLive });
  }, [active]);

  return { videoRef, fault, live };
}
