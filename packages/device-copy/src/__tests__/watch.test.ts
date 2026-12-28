import { describe, expect, it, vi } from "vitest";

import { serialQueue, watchForChanges, type HintListener } from "../index";

/**
 * When the copy is re-read: on a realtime hint and when
 * the channel (re)opens — and on a timer ONLY while the channel is down.
 */

function fakeSource() {
  const held: { to: HintListener | null; unsubscribed: number } = { to: null, unsubscribed: 0 };
  return {
    subscribe: (heard: HintListener) => {
      held.to = heard;
      return () => {
        held.unsubscribed += 1;
        held.to = null;
      };
    },
    hint: () => held.to?.hint(),
    status: (connected: boolean) => held.to?.status(connected),
    get unsubscribed() {
      return held.unsubscribed;
    },
  };
}

function fakeTimer() {
  const running = new Map<number, { ms: number; run: () => void }>();
  const ids = { last: 0 };
  return {
    every: (ms: number, run: () => void) => {
      ids.last += 1;
      const id = ids.last;
      running.set(id, { ms, run });
      return () => running.delete(id);
    },
    /** Fire every armed timer once, as if its period elapsed. */
    elapse: () => [...running.values()].forEach((t) => t.run()),
    get armed() {
      return [...running.values()].map((t) => t.ms);
    },
  };
}

/** Let queued refetches settle. */
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

/** Start a watcher over the fakes; returns its stop. */
function start(source: ReturnType<typeof fakeSource>, timer: ReturnType<typeof fakeTimer>, refetch: () => Promise<void>) {
  return watchForChanges({ subscribe: source.subscribe, refetch, fallbackMs: 120_000, every: timer.every });
}

describe("watchForChanges", () => {
  it("reads once at start, and polls only while the channel is down", async () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const refetch = vi.fn(async () => undefined);
    start(source, timer, refetch);
    await flush();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(timer.armed).toEqual([120_000]);
    timer.elapse();
    await flush();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("re-reads on every hint", async () => {
    const source = fakeSource();
    const refetch = vi.fn(async () => undefined);
    start(source, fakeTimer(), refetch);
    source.status(true);
    await flush();
    refetch.mockClear();
    source.hint();
    await flush();
    source.hint();
    await flush();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("catches up when the channel opens, and stops the timer while it is up", async () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const refetch = vi.fn(async () => undefined);
    start(source, timer, refetch);
    await flush();
    refetch.mockClear();
    source.status(true);
    await flush();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(timer.armed).toEqual([]);
    // A repeated "connected" is not a re-open: no second catch-up.
    source.status(true);
    await flush();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("re-arms the timer when the channel drops, and catches up again on re-open", async () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const refetch = vi.fn(async () => undefined);
    start(source, timer, refetch);
    source.status(true);
    await flush();
    source.status(false);
    expect(timer.armed).toEqual([120_000]);
    refetch.mockClear();
    source.status(true);
    await flush();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(timer.armed).toEqual([]);
  });

  it("runs one read at a time, folding hints that land mid-read into one more", async () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const gate: { release: () => void } = { release: () => undefined };
    const gauge = { running: 0, peak: 0, calls: 0 };
    const refetch = async (): Promise<void> => {
      gauge.calls += 1;
      gauge.running += 1;
      gauge.peak = Math.max(gauge.peak, gauge.running);
      await new Promise<void>((resolve) => {
        gate.release = resolve;
      });
      gauge.running -= 1;
    };
    watchForChanges({ subscribe: source.subscribe, refetch, fallbackMs: 1, every: timer.every });
    source.hint();
    source.hint();
    source.hint();
    gate.release();
    await flush();
    gate.release();
    await flush();
    expect(gauge.peak).toBe(1);
    // The start read, then ONE more for the three hints that queued behind it.
    expect(gauge.calls).toBe(2);
  });

  it("keeps watching after a read fails, and reports the failure", async () => {
    const source = fakeSource();
    const onError = vi.fn();
    const refetch = vi.fn(async () => {
      throw new Error("offline");
    });
    watchForChanges({ subscribe: source.subscribe, refetch, fallbackMs: 1, every: fakeTimer().every, onError });
    await flush();
    source.hint();
    await flush();
    expect(refetch).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("stops: unsubscribes, disarms, and ignores anything after", async () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const refetch = vi.fn(async () => undefined);
    const stop = start(source, timer, refetch);
    await flush();
    stop();
    expect(source.unsubscribed).toBe(1);
    expect(timer.armed).toEqual([]);
    refetch.mockClear();
    source.hint();
    await flush();
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe("serialQueue", () => {
  it("runs tasks one at a time, in order, and survives a failure", async () => {
    const order: string[] = [];
    const errors: unknown[] = [];
    const queue = serialQueue((error) => errors.push(error));
    const gate: { release: () => void } = { release: () => undefined };
    queue.run(async () => {
      await new Promise<void>((resolve) => {
        gate.release = resolve;
      });
      order.push("a");
    });
    queue.run(async () => {
      order.push("b");
      throw new Error("b failed");
    });
    queue.run(async () => {
      order.push("c");
    });
    await flush();
    expect(order).toEqual([]);
    gate.release();
    await queue.idle();
    expect(order).toEqual(["a", "b", "c"]);
    expect(errors).toHaveLength(1);
  });
});

describe("watchForChanges with a source already connected at subscribe", () => {
  it("arms no timer and reads once", async () => {
    const timer = fakeTimer();
    const refetch = vi.fn(async () => undefined);
    watchForChanges({
      subscribe: (heard) => {
        heard.status(true);
        return () => undefined;
      },
      refetch,
      fallbackMs: 1,
      every: timer.every,
    });
    await flush();
    expect(timer.armed).toEqual([]);
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("watchForChanges when a read fails badly", () => {
  it("catches a refetch that throws synchronously, and keeps reading", async () => {
    const source = fakeSource();
    const onError = vi.fn();
    const refetch = vi.fn((): Promise<void> => {
      throw new Error("sync throw");
    });
    watchForChanges({ subscribe: source.subscribe, refetch, fallbackMs: 1, every: fakeTimer().every, onError });
    await flush();
    expect(() => source.hint()).not.toThrow();
    await flush();
    // Had `running` stuck at true, the hint would have folded into nothing.
    expect(refetch).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("reports nothing once stopped, even for a read that was already running", async () => {
    const source = fakeSource();
    const onError = vi.fn();
    const gate: { fail: (error: Error) => void } = { fail: () => undefined };
    const refetch = () =>
      new Promise<void>((_resolve, reject) => {
        gate.fail = reject;
      });
    const stop = watchForChanges({ subscribe: source.subscribe, refetch, fallbackMs: 1, every: fakeTimer().every, onError });
    await flush();
    stop();
    gate.fail(new Error("late"));
    await flush();
    expect(onError).not.toHaveBeenCalled();
  });
});
