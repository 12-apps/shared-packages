import { describe, expect, it } from "vitest";

import type { BaileysHistorySet, BaileysMessage } from "../baileys-port";
import { HistoryRequests, chatHistory, historyMessage } from "../history";
import type { WhatsAppWebTimers } from "../timers";

const CONTACT = "5511987654321";
const LID = "98765@lid";

const message = (id: string, seconds: number, body: object, key: Partial<BaileysMessage["key"]> = {}): BaileysMessage => ({
  key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id, fromMe: false, ...key },
  message: body,
  messageTimestamp: seconds,
});
const said = (id: string, seconds: number, body: string, fromMe = false) => message(id, seconds, { conversation: body }, { fromMe });

/** Timers the suite fires by hand; `pending` counts the ones still set. */
function manualTimers() {
  const due = new Set<{ run: () => void }>();
  const timers: WhatsAppWebTimers = {
    setTimeout: (run) => {
      const timer = { run };
      due.add(timer);
      return timer;
    },
    clearTimeout: (handle) => void due.delete(handle as { run: () => void }),
  };
  const expire = () => {
    const runs = [...due];
    due.clear();
    runs.forEach((timer) => timer.run());
  };
  return { timers, expire, pending: () => due.size };
}

describe("one message of a history", () => {
  it("keeps text and the side it came from, and gives media a placeholder kind with no content", () => {
    expect(historyMessage(said("A", 100, "oi", true))).toEqual({ externalId: "A", fromMe: true, sentAt: new Date(100_000), text: "oi", kind: "text" });
    expect(historyMessage(message("B", 101, { imageMessage: { mediaKey: "SECRET", caption: "foto" } }))).toEqual({
      externalId: "B",
      fromMe: false,
      sentAt: new Date(101_000),
      text: null,
      kind: "image",
    });
    expect(historyMessage(message("C", 102, { audioMessage: { mediaKey: "SECRET", mimetype: "audio/ogg" } }))).toMatchObject({ text: null, kind: "audio" });
    expect(JSON.stringify(historyMessage(message("B", 101, { imageMessage: { mediaKey: "SECRET" } })))).not.toContain("SECRET");
  });

  it("skips a protocol message, one with no id or time, and a malformed one", () => {
    expect(historyMessage(message("P", 1, { protocolMessage: { type: 0 } }))).toBeNull();
    expect(historyMessage({ ...said("N", 1, "x"), messageTimestamp: null })).toBeNull();
    expect(historyMessage({ key: {}, message: { conversation: "x" }, messageTimestamp: 1 })).toBeNull();
    expect(historyMessage({} as BaileysMessage)).toBeNull();
  });
});

describe("one chat out of a batch", () => {
  it("keeps this contact's messages only, each id once, oldest first, the newest `count`", () => {
    const batch = [
      said("3", 300, "c"),
      said("1", 100, "a"),
      said("2", 200, "b", true),
      said("2", 200, "b", true),
      message("g", 150, { conversation: "group" }, { remoteJid: "1203@g.us" }),
      message("o", 160, { conversation: "other" }, { remoteJid: "5511900000000@s.whatsapp.net" }),
    ];
    expect(chatHistory(CONTACT, batch, 50).map((m) => m.externalId)).toEqual(["1", "2", "3"]);
    expect(chatHistory(CONTACT, batch, 2).map((m) => m.externalId)).toEqual(["2", "3"]);
    expect(chatHistory(CONTACT, batch, 0)).toEqual([]);
  });

  it("finds a LID contact's chat by either of its addresses", () => {
    const viaLid = message("L", 1, { conversation: "x" }, { remoteJid: LID });
    const viaPhone = message("P", 2, { conversation: "y" }, { remoteJid: LID, remoteJidAlt: `${CONTACT}@s.whatsapp.net` });
    expect(chatHistory(LID, [viaLid, viaPhone], 10).map((m) => m.externalId)).toEqual(["L", "P"]);
  });
});

describe("pending requests", () => {
  const answer = (messages: BaileysMessage[], extra: Partial<BaileysHistorySet> = {}): BaileysHistorySet => ({ messages, syncType: 6, ...extra });

  it("settles with the chat's messages from an on-demand answer, and ignores any other sync", async () => {
    const requests = new HistoryRequests(manualTimers().timers);
    const wait = requests.wait(CONTACT, 10, 3000);
    requests.answer({ messages: [said("1", 1, "x")], syncType: 0 });
    requests.answer({ messages: [said("1", 1, "x")], syncType: null });
    requests.answer(answer([message("o", 1, { conversation: "y" }, { remoteJid: "5511900000000@s.whatsapp.net" })]));
    requests.answer(answer([said("1", 1, "x"), said("2", 2, "y", true)]));
    expect((await wait.result).map((m) => m.externalId)).toEqual(["1", "2"]);
    requests.answer(answer([said("3", 3, "late")]));
    expect((await wait.result).map((m) => m.externalId)).toEqual(["1", "2"]);
  });

  it("accepts the sync type by its name", async () => {
    const requests = new HistoryRequests(manualTimers().timers);
    const wait = requests.wait(CONTACT, 10, 3000);
    requests.answer(answer([said("1", 1, "x")], { syncType: "ON_DEMAND" }));
    expect(await wait.result).toHaveLength(1);
  });

  it("tells two requests apart by the id the answer names, once the call returned it", async () => {
    const requests = new HistoryRequests(manualTimers().timers);
    const first = requests.wait(CONTACT, 10, 3000);
    const second = requests.wait(CONTACT, 10, 3000);
    first.setRequestId("R1");
    second.setRequestId("R2");
    requests.answer(answer([said("b", 2, "for the second")], { peerDataRequestSessionId: "R2" }));
    expect((await second.result).map((m) => m.externalId)).toEqual(["b"]);
    requests.answer(answer([said("a", 1, "for the first")], { peerDataRequestSessionId: "R1" }));
    expect((await first.result).map((m) => m.externalId)).toEqual(["a"]);
  });

  it("settles with nothing at the deadline, when abandoned or flushed, and drops what comes after", async () => {
    const deadlines = manualTimers();
    const requests = new HistoryRequests(deadlines.timers);
    const timedOut = requests.wait(CONTACT, 10, 3000);
    deadlines.expire();
    const abandoned = requests.wait(CONTACT, 10, 3000);
    const flushed = requests.wait(CONTACT, 10, 3000);
    abandoned.abandon();
    flushed.abandon();
    expect(await timedOut.result).toEqual([]);
    expect(await abandoned.result).toEqual([]);
    expect(await flushed.result).toEqual([]);
    const open = requests.wait(CONTACT, 10, 3000);
    requests.flush();
    expect(await open.result).toEqual([]);
    requests.answer(answer([said("1", 1, "late")]));
    expect(await timedOut.result).toEqual([]);
  });

  it("clears the deadline once a request settles, however it settles", async () => {
    const deadlines = manualTimers();
    const requests = new HistoryRequests(deadlines.timers);
    const answered = requests.wait(CONTACT, 10, 3000);
    const abandoned = requests.wait(CONTACT, 10, 3000);
    const flushed = requests.wait(LID, 10, 3000);
    requests.answer(answer([said("1", 1, "x")]));
    abandoned.abandon();
    requests.flush();
    await Promise.all([answered.result, abandoned.result, flushed.result]);
    expect(deadlines.pending()).toBe(0);
  });

  it("gives an answer naming a request id to that request, even when an older one has no id yet", async () => {
    const requests = new HistoryRequests(manualTimers().timers);
    const first = requests.wait(CONTACT, 10, 3000);
    const second = requests.wait(CONTACT, 10, 3000);
    second.setRequestId("R2");
    requests.answer(answer([said("b", 2, "for the second")], { peerDataRequestSessionId: "R2" }));
    expect((await second.result).map((m) => m.externalId)).toEqual(["b"]);
    requests.answer(answer([said("a", 1, "for the first")], { peerDataRequestSessionId: "R1" }));
    expect((await first.result).map((m) => m.externalId)).toEqual(["a"]);
  });

  it("gives an answer with no id to the oldest request for that chat", async () => {
    const requests = new HistoryRequests(manualTimers().timers);
    const first = requests.wait(CONTACT, 10, 3000);
    const second = requests.wait(CONTACT, 10, 3000);
    second.setRequestId("R2");
    first.setRequestId("R1");
    requests.answer(answer([said("a", 1, "no id")]));
    expect((await first.result).map((m) => m.externalId)).toEqual(["a"]);
    requests.answer(answer([said("b", 2, "no id again")]));
    expect((await second.result).map((m) => m.externalId)).toEqual(["b"]);
  });

  it("fetches without waiting on the call: a call that never settles still ends at the deadline", async () => {
    const deadlines = manualTimers();
    const requests = new HistoryRequests(deadlines.timers);
    const errors: unknown[] = [];
    const result = requests.fetch(CONTACT, 10, 3000, () => new Promise<string>(() => undefined), (error) => errors.push(error));
    deadlines.expire();
    expect(await result).toEqual([]);
    const failed = requests.fetch(CONTACT, 10, 3000, () => Promise.reject(new Error("closed")), (error) => errors.push(error));
    expect(await failed).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(deadlines.pending()).toBe(0);
  });
});

describe("HistoryRequests.fetch with a throwing onError", () => {
  it("swallows the host callback's throw instead of leaving an unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const listen = (reason: unknown): void => void unhandled.push(reason);
    process.on("unhandledRejection", listen);
    try {
      const requests = new HistoryRequests();
      const result = requests.fetch("5511987654321", 10, 50, () => Promise.reject(new Error("socket")), () => {
        throw new Error("host");
      });
      await expect(result).resolves.toEqual([]);
      // Let the detached chain and the runtime's rejection tracking run.
      for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", listen);
    }
  });
});
