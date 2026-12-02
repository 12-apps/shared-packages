import { afterEach, describe, expect, it, vi } from "vitest";
import { createScale } from "../reader";
import { createScaleRegistry } from "../registry";
import type { ByteTransport, ScaleEvent, SerialConfig } from "../types";
import { createUranoPopLight } from "../urano";
import { captures, frame } from "./urano-captures";

const uranoPopLight = createUranoPopLight("Urano US 31/2 POP Light");

function fakeTransport({ respondOnOpen = false }: { respondOnOpen?: boolean } = {}) {
  const data = new Set<(bytes: Uint8Array) => void>();
  const closed = new Set<() => void>();
  const send = (hex: string) => { for (const listener of data) listener(frame(hex)); };
  const transport = {
    open: vi.fn<(config: SerialConfig) => Promise<void>>(async () => {
      if (respondOnOpen) send(captures.empty);
    }),
    write: vi.fn<(bytes: Uint8Array) => Promise<void>>(async () => {}),
    close: vi.fn(async () => {}),
    onData(listener) {
      data.add(listener);
      return () => data.delete(listener);
    },
    onClose(listener) {
      closed.add(listener);
      return () => closed.delete(listener);
    },
  } satisfies ByteTransport;
  return { transport, send, unplug: () => { for (const listener of closed) listener(); } };
}

const registry = createScaleRegistry([uranoPopLight]);

afterEach(() => vi.useRealTimers());

async function startReader(options: { clearAfterSilenceMs?: number; profile?: string; registry?: ReturnType<typeof createScaleRegistry> } = {}) {
  vi.useFakeTimers();
  const { transport, send } = fakeTransport();
  const created = createScale({
    transport, registry: options.registry ?? registry, profile: options.profile ?? uranoPopLight.id, silenceMs: 8000,
    ...(options.clearAfterSilenceMs !== undefined && { clearAfterSilenceMs: options.clearAfterSilenceMs }),
  });
  const seen: ScaleEvent[] = [];
  created.subscribe((event) => seen.push(event));
  created.start();
  await vi.advanceTimersByTimeAsync(0);
  const settled = () => seen.flatMap((event) => event.kind === "settled" ? [event.reading.netGrams] : []);
  return { scale: created, send, settled };
}

describe("scale reader", () => {
  it("settles twice only after returning to zero and retries the transport after removal", async () => {
    vi.useFakeTimers();
    const { transport, send, unplug } = fakeTransport();
    const reader = createScale({ transport, registry, profile: uranoPopLight.id, reconnectMs: 100 });
    const events: ScaleEvent[] = [];
    reader.subscribe((event) => events.push(event));
    reader.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(transport.write).toHaveBeenCalledWith(Uint8Array.of(5));
    for (const raw of [captures.empty, captures.plate, captures.plate, captures.second, captures.second]) send(raw);
    unplug();
    await vi.advanceTimersByTimeAsync(100);
    for (const raw of [captures.second, captures.second, captures.empty, captures.second, captures.second]) send(raw);
    await reader.stop();
    expect(events.flatMap((event) => event.kind === "settled" ? [event.reading.netGrams] : [])).toEqual([286, 428]);
    expect(events.some((event) => event.kind === "disconnected")).toBe(true);
    expect(events.some((event) => event.kind === "reconnected")).toBe(true);
    expect(transport.close).toHaveBeenCalledTimes(2);
  });

  it("reports silence once and requires fresh samples after it", async () => {
    vi.useFakeTimers();
    const { transport, send } = fakeTransport();
    const reader = createScale({ transport, registry, profile: uranoPopLight.id });
    const events: ScaleEvent[] = [];
    reader.subscribe((event) => events.push(event));
    reader.start();
    await vi.advanceTimersByTimeAsync(0);
    send(captures.plate);
    await vi.advanceTimersByTimeAsync(2500);
    send(captures.plate);
    expect(events.filter((event) => event.kind === "silent")).toEqual([{ kind: "silent", durationMs: 1500 }]);
    expect(events.some((event) => event.kind === "settled")).toBe(false);
    send(captures.plate);
    expect(events.at(-1)?.kind).toBe("settled");
    await reader.stop();
  });


  describe("clearing the plate on silence", () => {

    it("keeps waiting for zero across a silence when the option is unset", async () => {
      const { scale, send, settled } = await startReader();
      send(captures.second);
      send(captures.second);
      await vi.advanceTimersByTimeAsync(4000);
      send(captures.plate);
      send(captures.plate);
      await scale.stop();
      expect(settled()).toEqual([428]);
    });

    it("settles a new plate after a silence at least as long as the option", async () => {
      const { scale, send, settled } = await startReader({ clearAfterSilenceMs: 3000 });
      send(captures.second);
      send(captures.second);
      await vi.advanceTimersByTimeAsync(3000);
      send(captures.plate);
      send(captures.plate);
      await scale.stop();
      expect(settled()).toEqual([428, 286]);
    });

    it("does not clear on a shorter silence, such as a hand moving the plate", async () => {
      const { scale, send, settled } = await startReader({ clearAfterSilenceMs: 3000 });
      send(captures.second);
      send(captures.second);
      await vi.advanceTimersByTimeAsync(2000);
      send(captures.plate);
      send(captures.plate);
      await scale.stop();
      expect(settled()).toEqual([428]);
    });

    it("does not settle the same plate again after the silence until another weight is seen", async () => {
      const { scale, send, settled } = await startReader({ clearAfterSilenceMs: 3000 });
      send(captures.second);
      send(captures.second);
      await vi.advanceTimersByTimeAsync(3500);
      send(captures.second);
      send(captures.second);
      send(captures.second);
      expect(settled()).toEqual([428]);
      send(captures.plate);
      send(captures.second);
      send(captures.second);
      await scale.stop();
      expect(settled()).toEqual([428, 428]);
    });

    it("clears on a zero even for the same plate", async () => {
      const { scale, send, settled } = await startReader({ clearAfterSilenceMs: 3000 });
      send(captures.second);
      send(captures.second);
      await vi.advanceTimersByTimeAsync(3500);
      send(captures.tared);
      send(captures.second);
      send(captures.second);
      await scale.stop();
      expect(settled()).toEqual([428, 428]);
    });

    it("clears on a negative reading, with or without the option", async () => {
      // A profile whose frames are "net/tare;" in grams, signed: the Urano sends no negative frame.
      const signed = {
        ...uranoPopLight,
        id: "signed",
        createParser: () => ({
          push: (bytes: Uint8Array) => [...Buffer.from(bytes).toString("latin1").matchAll(/(-?\d+)\/(\d+);/g)]
            .map(([, net, tare]) => ({ netGrams: Number(net), tareGrams: Number(tare), stable: true as const, raw: bytes })),
        }),
      };
      const hex = (text: string) => Buffer.from(text, "latin1").toString("hex");
      for (const clearAfterSilenceMs of [undefined, 3000]) {
        const { scale, send, settled } = await startReader({ clearAfterSilenceMs, profile: "signed", registry: createScaleRegistry([signed]) });
        for (const text of ["428/286;", "428/286;", "-286/286;", "428/286;", "428/286;"]) send(hex(text));
        await scale.stop();
        expect(settled()).toEqual([428, 428]);
      }
    });

    it("refuses a timing that is not positive", () => {
      const { transport } = fakeTransport();
      expect(() => createScale({ transport, registry, profile: uranoPopLight.id, clearAfterSilenceMs: 0 })).toThrow("Scale timings must be positive");
    });
  });

  it("stops and closes when an in-flight write never replies", async () => {
    vi.useFakeTimers();
    const { transport } = fakeTransport();
    transport.write.mockImplementation(() => new Promise(() => {}));
    const reader = createScale({ transport, registry, profile: uranoPopLight.id });
    reader.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(transport.write).toHaveBeenCalledOnce();
    await reader.stop();
    expect(transport.close).toHaveBeenCalledOnce();
  });

  it("bounds probing across a stalled open and a stalled write", async () => {
    vi.useFakeTimers();
    const { transport } = fakeTransport();
    transport.open.mockImplementationOnce(() => new Promise(() => {}));
    transport.write.mockImplementation(() => new Promise(() => {}));
    const second = { ...uranoPopLight, id: "second" };
    const probing = createScaleRegistry([uranoPopLight, second]).detect(transport);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(probing).resolves.toBeUndefined();
    expect(transport.open).toHaveBeenCalledTimes(2);
    expect(transport.close).toHaveBeenCalledTimes(2);
  });

  it("keeps a streaming profile that emits its first sample while opening", async () => {
    const streaming = { ...uranoPopLight, id: "stream", request: { kind: "stream" } as const };
    const noMatch = { ...uranoPopLight, id: "unmatched", createParser: () => ({ push: () => [] }) };
    const { transport } = fakeTransport({ respondOnOpen: true });
    const detected = await createScaleRegistry([streaming, noMatch]).detect(transport);
    expect(detected?.id).toBe(streaming.id);
    expect(transport.close).toHaveBeenCalledOnce();
    expect(transport.write).not.toHaveBeenCalled();
  });
});
