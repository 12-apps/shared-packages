/**
 * The clock a good sync leaves on the device, and the two readings a host's
 * safety net is built from. Pure: every input is an instant the caller read.
 *
 * Two clocks, never confused:
 *
 *  - the DEVICE clock (`Date.now()` on the device) — what the device believes;
 *  - the SERVER clock — the device clock corrected by the skew measured at the
 *    last good sync (`generatedAt − device`).
 *
 * {@link clockWentBack} and {@link outOfTouchMs} compare DEVICE against DEVICE
 * on purpose: a device that simply runs slow is what the skew corrects, and
 * must never trip either. What to DO about them — hide saved promotions, stop
 * selling — is the host's policy, not this module's.
 */

/** What a good sync records, all on the device's own clock. */
export interface SyncMark {
  /** The device clock when the sync's document arrived. */
  deviceAt: number;
  /** `generatedAt − deviceAt`: add it to the device clock to get the server's. */
  skewMs: number;
}

/** Measure a sync: the server's `generatedAt` against the device clock at arrival. */
export function syncMark(generatedAt: string | undefined, deviceAt: number): SyncMark {
  const server = generatedAt === undefined ? Number.NaN : Date.parse(generatedAt);
  return { deviceAt, skewMs: Number.isFinite(server) ? server - deviceAt : 0 };
}

/** The server's clock: the device clock corrected by the last sync's skew. */
export function serverNow(deviceNow: number, mark: SyncMark | null): number {
  return deviceNow + (mark?.skewMs ?? 0);
}

/**
 * Whether the device clock reads earlier than the last sync's device time, by
 * more than `toleranceMs`: a device with no clock battery that booted offline
 * after a power cut. False before any sync.
 */
export function clockWentBack(input: { deviceNow: number; mark: SyncMark | null; toleranceMs: number }): boolean {
  const { deviceNow, mark, toleranceMs } = input;
  return mark !== null && deviceNow < mark.deviceAt - toleranceMs;
}

/**
 * How long the device has gone without hearing the server: since the later of
 * the last good sync and the last touch (a host may count a live realtime
 * channel as touch). Null before any sync.
 */
export function outOfTouchMs(input: {
  deviceNow: number;
  mark: SyncMark | null;
  lastInTouch: number | null;
}): number | null {
  const { deviceNow, mark, lastInTouch } = input;
  if (mark === null) return null;
  return deviceNow - Math.max(lastInTouch ?? mark.deviceAt, mark.deviceAt);
}
