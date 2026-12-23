import { describe, expect, it } from "vitest";

import { clockWentBack, isNewer, outOfTouchMs, serverNow, syncMark } from "../index";

/** The pure halves of the copy: which read is a sync, and the clock it leaves. */

const HOUR = 3_600_000;
const SYNC = Date.parse("2026-10-16T19:00:00Z");

describe("isNewer — only a newer generatedAt replaces the copy", () => {
  it("is new when the device holds no copy at all", () => {
    expect(isNewer("2026-10-16T19:00:00.000Z", null)).toBe(true);
  });

  it("is new only when strictly later than the held stamp", () => {
    const held = "2026-10-16T19:00:00.000Z";
    expect(isNewer("2026-10-16T19:00:01.000Z", held)).toBe(true);
    expect(isNewer(held, held)).toBe(false);
    expect(isNewer("2026-10-16T18:00:00.000Z", held)).toBe(false);
  });

  it("counts a stamp it cannot read, on either side, as new", () => {
    expect(isNewer(undefined, "2026-10-16T19:00:00.000Z")).toBe(true);
    expect(isNewer("2026-10-16T19:00:00.000Z", undefined)).toBe(true);
    expect(isNewer("not a date", "2026-10-16T19:00:00.000Z")).toBe(true);
  });
});

describe("the skew", () => {
  it("records the server's clock against the device's at arrival", () => {
    const mark = syncMark("2026-10-16T19:00:00Z", SYNC - 10 * 60_000);
    expect(mark).toEqual({ deviceAt: SYNC - 10 * 60_000, skewMs: 10 * 60_000 });
    // Twenty minutes later on the device, the server reads 19:20.
    expect(serverNow(SYNC - 10 * 60_000 + 20 * 60_000, mark)).toBe(SYNC + 20 * 60_000);
  });

  it("is zero with no readable server time, and the device clock stands", () => {
    expect(syncMark(undefined, SYNC).skewMs).toBe(0);
    expect(syncMark("not a date", SYNC).skewMs).toBe(0);
    expect(serverNow(SYNC, null)).toBe(SYNC);
  });
});

describe("clockWentBack — a device clock that reads before its own last sync", () => {
  const mark = syncMark("2026-10-16T19:00:00Z", SYNC);

  it("trips past the tolerance, and only past it", () => {
    expect(clockWentBack({ deviceNow: SYNC - 6 * 60_000, mark, toleranceMs: 5 * 60_000 })).toBe(true);
    expect(clockWentBack({ deviceNow: SYNC - 5 * 60_000, mark, toleranceMs: 5 * 60_000 })).toBe(false);
  });

  it("never trips on a device that merely runs slow — the skew corrects that", () => {
    const slow = syncMark("2026-10-16T19:00:00Z", SYNC - 3 * 365 * 24 * HOUR);
    expect(clockWentBack({ deviceNow: slow.deviceAt + HOUR, mark: slow, toleranceMs: 0 })).toBe(false);
  });

  it("is false before any sync", () => {
    expect(clockWentBack({ deviceNow: 0, mark: null, toleranceMs: 0 })).toBe(false);
  });
});

describe("outOfTouchMs — how long since the device last heard the server", () => {
  const mark = syncMark("2026-10-16T19:00:00Z", SYNC);

  it("counts from the later of the sync and the last touch", () => {
    expect(outOfTouchMs({ deviceNow: SYNC + 2 * HOUR, mark, lastInTouch: null })).toBe(2 * HOUR);
    expect(outOfTouchMs({ deviceNow: SYNC + 2 * HOUR, mark, lastInTouch: SYNC + HOUR })).toBe(HOUR);
    // A touch older than the sync is ignored: the sync is contact too.
    expect(outOfTouchMs({ deviceNow: SYNC + 2 * HOUR, mark, lastInTouch: SYNC - HOUR })).toBe(2 * HOUR);
  });

  it("is null before any sync: there is nothing to be out of touch with", () => {
    expect(outOfTouchMs({ deviceNow: SYNC, mark: null, lastInTouch: SYNC })).toBeNull();
  });
});
