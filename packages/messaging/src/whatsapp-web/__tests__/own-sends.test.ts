import { describe, expect, it } from "vitest";

import type { SentElsewhereEvent } from "../../core/types";
import { OwnSends } from "../own-sends";
import type { WhatsAppWebTimers } from "../timers";

const AT = new Date("2026-11-14T12:00:00.000Z");

const fromMe = (externalId: string): SentElsewhereEvent => ({
  type: "sent_elsewhere",
  accountId: "5511900000000",
  contactId: "5511987654321",
  externalId,
  sentAt: AT,
  content: { kind: "TEXT", text: externalId },
});

/** Timers the suite fires by hand. */
function manualTimers() {
  const due = new Set<{ run: () => void; ms: number }>();
  const timers: WhatsAppWebTimers = {
    setTimeout: (run, ms) => {
      const timer = { run, ms };
      due.add(timer);
      return timer;
    },
    clearTimeout: (handle) => void due.delete(handle as { run: () => void; ms: number }),
  };
  const fire = () => {
    const runs = [...due.values()];
    due.clear();
    runs.forEach((timer) => timer.run());
  };
  return { timers, fire, delays: () => [...due.values()].map((timer) => timer.ms) };
}

/** A send the suite settles by hand. */
function pendingSend(externalId: string) {
  const gate: { open: () => void } = { open: () => undefined };
  const done = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return { run: async () => (await done, { externalId }), settle: () => gate.open() };
}

function setup(options: { maxHeld?: number } = {}) {
  const clock = manualTimers();
  const released: string[][] = [];
  const own = new OwnSends((events) => void released.push(events.map((event) => event.externalId)), { timers: clock.timers, ...options });
  return { own, released, clock };
}

describe("judging each held event by the sends in flight when it arrived", () => {
  it("releases an event once the sends it waited on settle, not when a later send settles", async () => {
    const t = setup();
    const first = pendingSend("OUT-1");
    const firstDone = t.own.track(first.run);
    expect(t.own.accept([fromMe("OUT-1"), fromMe("PHONE-1")])).toEqual([]);
    const second = pendingSend("OUT-2");
    void t.own.track(second.run);
    first.settle();
    await firstDone;
    // PHONE-1 arrived while only the first send was in flight: the second, still pending, does not hold it.
    expect(t.released).toEqual([["PHONE-1"]]);
    expect(t.own.accept([fromMe("PHONE-2")])).toEqual([]);
    expect(t.released).toEqual([["PHONE-1"]]);
  });

  it("holds an event that arrived during two sends until both settle", async () => {
    const t = setup();
    const first = pendingSend("OUT-1");
    const second = pendingSend("OUT-2");
    const done = [t.own.track(first.run), t.own.track(second.run)];
    t.own.accept([fromMe("OUT-2"), fromMe("PHONE-1")]);
    first.settle();
    await done[0];
    expect(t.released).toEqual([]);
    second.settle();
    await done[1];
    expect(t.released).toEqual([["PHONE-1"]]);
  });
});

describe("bounds", () => {
  it("releases an event held by a send that never settles once the max hold passes, 30 s by default", () => {
    const t = setup();
    void t.own.track(() => new Promise<{ externalId: string }>(() => undefined));
    t.own.accept([fromMe("PHONE-1")]);
    expect(t.clock.delays()).toEqual([30_000]);
    t.clock.fire();
    expect(t.released).toEqual([["PHONE-1"]]);
  });

  it("clears the max-hold timer of an event released by its send", async () => {
    const t = setup();
    const send = pendingSend("OUT-1");
    const done = t.own.track(send.run);
    t.own.accept([fromMe("PHONE-1")]);
    send.settle();
    await done;
    expect(t.clock.delays()).toEqual([]);
  });

  it("judges and releases the oldest held events first when more than the cap are held", () => {
    const t = setup({ maxHeld: 2 });
    void t.own.track(() => new Promise<{ externalId: string }>(() => undefined));
    t.own.accept([fromMe("PHONE-1"), fromMe("PHONE-2")]);
    t.own.accept([fromMe("PHONE-3")]);
    expect(t.released).toEqual([["PHONE-1"]]);
    expect(t.clock.delays()).toHaveLength(2);
  });

  it("releases everything held on reset, and holds nothing for the sends that were in flight", () => {
    const t = setup();
    void t.own.track(() => new Promise<{ externalId: string }>(() => undefined));
    t.own.accept([fromMe("PHONE-1")]);
    t.own.reset();
    expect(t.released).toEqual([["PHONE-1"]]);
    expect(t.clock.delays()).toEqual([]);
    expect(t.own.accept([fromMe("PHONE-2")]).map((event) => event.externalId)).toEqual(["PHONE-2"]);
  });

  it("still drops a known echo when it releases on a timeout", async () => {
    const t = setup();
    const known = pendingSend("OUT-1");
    await Promise.all([t.own.track(known.run), Promise.resolve(known.settle())]);
    void t.own.track(() => new Promise<{ externalId: string }>(() => undefined));
    t.own.accept([fromMe("OUT-1"), fromMe("PHONE-1")]);
    t.clock.fire();
    expect(t.released).toEqual([["PHONE-1"]]);
  });
});
