import { describe, expect, it } from "vitest";

import { ChannelMediaFailure, ChannelSendFailure } from "../../core/channel";
import { createHarness, TENANT } from "../../__tests__/harness";
import { createWhatsAppWebAdapter } from "../adapter";
import { createMemoryAuthStateStore, loadAuthState } from "../auth-state";
import type { BaileysEventMap, BaileysMessage, BaileysMessageKey, BaileysModule, BaileysPresence, BaileysSocket } from "../baileys-port";
import { parseEnvelope } from "../envelope";
import type { WhatsAppWebTimers } from "../timers";
import { createWhatsAppWebSession, renderOutboundText, type WhatsAppWebSessionConfig, type WhatsAppWebStatus } from "../session";

declare global {
  /** Vite's `import.meta.glob`, which vitest transforms at build time (the package has no `vite/client` types). */
  interface ImportMeta {
    glob<T>(patterns: string[], options: { query: "?raw"; import: "default"; eager: true }): Record<string, T>;
  }
}

const ACCOUNT = "5511900000000";
const CONTACT = "5511987654321";
const AT = new Date("2026-11-14T12:00:00.000Z");

/** A socket that records what it is asked and emits what the suite tells it to. */
class FakeSocket implements BaileysSocket {
  readonly listeners = new Map<string, ((data: unknown) => void)[]>();
  readonly sent: { jid: string; content: { text: string } }[] = [];
  user: { id: string } | undefined;
  ended = false;
  loggedOut = false;
  sendError: unknown = null;
  readonly presence: { type: BaileysPresence; jid: string | undefined }[] = [];
  readonly reads: BaileysMessageKey[][] = [];
  readonly historyCalls: { count: number; key: BaileysMessageKey; timestamp: number }[] = [];
  /** What the next call of each of these does: throw this, instead of answering. */
  callError: unknown = null;
  /** The id a history request returns; the suite emits the answer itself. */
  historyRequestId = "REQ-1";
  /** Runs inside `fetchMessageHistory`, before it returns the request id: where the answer can beat the call. */
  beforeHistoryResolves: (() => void) | null = null;
  /** Runs inside `sendMessage`, after the message is sent and before it resolves: where an echo can arrive early. */
  beforeSendResolves: ((message: BaileysMessage) => void) | null = null;
  /** A send that leaves and never resolves: the socket hung. */
  hangSends = false;
  /** A history call that never settles. */
  hangHistory = false;
  /** The phone-number JID the socket reports beside a LID it sent to. */
  sentJidAlt: string | null = null;
  readonly ev = {
    on: <E extends keyof BaileysEventMap>(event: E, listener: (data: BaileysEventMap[E]) => void) => {
      this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener as (data: unknown) => void]);
    },
  };
  emit<E extends keyof BaileysEventMap>(event: E, data: BaileysEventMap[E]): void {
    for (const listener of this.listeners.get(event) ?? []) listener(data);
  }
  open(): void {
    this.user = { id: `${ACCOUNT}:7@s.whatsapp.net` };
    this.emit("connection.update", { connection: "open" });
  }
  close(statusCode: number): void {
    this.emit("connection.update", { connection: "close", lastDisconnect: { error: { output: { statusCode } } } });
  }
  async sendMessage(jid: string, content: { text: string }): Promise<BaileysMessage | undefined> {
    if (this.sendError) throw this.sendError;
    this.sent.push({ jid, content });
    const message = { key: { remoteJid: jid, fromMe: true, id: `OUT-${this.sent.length}`, ...(this.sentJidAlt ? { remoteJidAlt: this.sentJidAlt } : {}) } };
    this.beforeSendResolves?.(message);
    if (this.hangSends) return new Promise<BaileysMessage | undefined>(() => undefined);
    return message;
  }
  async sendPresenceUpdate(type: BaileysPresence, jid?: string): Promise<void> {
    if (this.callError) throw this.callError;
    this.presence.push({ type, jid });
  }
  async readMessages(keys: BaileysMessageKey[]): Promise<void> {
    if (this.callError) throw this.callError;
    this.reads.push(keys);
  }
  async fetchMessageHistory(count: number, key: BaileysMessageKey, timestamp: number): Promise<string> {
    if (this.callError) throw this.callError;
    this.historyCalls.push({ count, key, timestamp });
    if (this.hangHistory) return new Promise<string>(() => undefined);
    this.beforeHistoryResolves?.();
    return this.historyRequestId;
  }
  async requestPairingCode(): Promise<string> {
    return "ABCD-1234";
  }
  async logout(): Promise<void> {
    this.loggedOut = true;
  }
  end(): void {
    this.ended = true;
  }
}

function fakeBaileys(download: () => Promise<Uint8Array> = async () => new Uint8Array([1, 2, 3])) {
  const sockets: FakeSocket[] = [];
  const baileys: BaileysModule = {
    makeWASocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    initAuthCreds: () => ({ registered: false, noiseKey: "fresh" }),
    BufferJSON: { replacer: (_key, value) => value, reviver: (_key, value) => value },
    downloadMediaMessage: download,
  };
  return { baileys, sockets, last: () => sockets[sockets.length - 1]! };
}

/** Let the session's async event handlers and its delivery chain run. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise<void>((resolve) => setImmediate(resolve));
};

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
  const expire = () => {
    const runs = [...due.values()];
    due.clear();
    runs.forEach((timer) => timer.run());
  };
  return { timers, expire, delays: () => [...due.values()].map((timer) => timer.ms) };
}

function setup(overrides: Partial<WhatsAppWebSessionConfig> = {}, download?: () => Promise<Uint8Array>) {
  const fake = fakeBaileys(download);
  const authStore = createMemoryAuthStateStore();
  const bodies: string[] = [];
  const statuses: WhatsAppWebStatus[] = [];
  const errors: string[] = [];
  const slept: number[] = [];
  const session = createWhatsAppWebSession({
    baileys: fake.baileys,
    authStore,
    deliver: async (rawBody) => {
      bodies.push(rawBody);
    },
    onStatus: (status) => statuses.push(status),
    onError: (_error, where) => errors.push(where),
    now: () => AT,
    sleep: async (ms) => {
      slept.push(ms);
    },
    reconnect: { maxAttempts: 2, delayMs: 100 },
    ...overrides,
  });
  return { ...fake, authStore, session, bodies, statuses, errors, slept };
}

/** What the account's other device sent: `fromMe`, and not through this session. */
const fromPhone = (id: string, text: string): BaileysMessage => ({
  key: { remoteJid: `${CONTACT}@s.whatsapp.net`, fromMe: true, id },
  message: { conversation: text },
  messageTimestamp: AT.getTime() / 1000,
});

const inbound = (id: string, text: string): BaileysMessage => ({
  key: { remoteJid: `${CONTACT}@s.whatsapp.net`, fromMe: false, id },
  message: { conversation: text },
  messageTimestamp: AT.getTime() / 1000,
  pushName: "Ana Souza",
});

describe("pairing and resuming", () => {
  it("shows the QR, then reports the linked account once open", async () => {
    const t = setup();
    await t.session.start();
    t.last().emit("connection.update", { qr: "2@qr-payload" });
    await settle();
    expect(t.session.status()).toEqual({ state: "qr", qr: "2@qr-payload" });
    t.last().open();
    await settle();
    expect(t.session.status()).toEqual({ state: "open", accountId: ACCOUNT });
    expect(t.session.accountId()).toBe(ACCOUNT);
  });

  it("asks for a pairing code ONCE instead of showing the QR when given a number", async () => {
    const t = setup({ pairingPhoneNumber: "+55 11 90000-0000" });
    await t.session.start();
    t.last().emit("connection.update", { qr: "2@a" });
    t.last().emit("connection.update", { qr: "2@b" });
    await settle();
    expect(t.statuses.filter((status) => status.state === "pairing-code")).toEqual([{ state: "pairing-code", code: "ABCD-1234" }]);
    expect(t.statuses.some((status) => status.state === "qr")).toBe(false);
  });

  it("saves the creds on every update, so a new session over the same store resumes without pairing", async () => {
    const t = setup();
    await t.session.start();
    t.last().emit("creds.update", {});
    await settle();
    expect(t.authStore.keys()).toContain("creds");
    const resumed = await loadAuthState(t.baileys, t.authStore);
    expect(resumed.isNew).toBe(false);
    expect(resumed.state.creds).toEqual({ registered: false, noiseKey: "fresh" });
  });

  it("stores signal keys by category and id, and deletes one set to null", async () => {
    const t = setup();
    const { state } = await loadAuthState(t.baileys, t.authStore);
    await state.keys.set({ session: { "a.0": "s1", "b.0": "s2" } });
    await state.keys.set({ session: { "b.0": null } });
    expect(await state.keys.get("session", ["a.0", "b.0"])).toEqual({ "a.0": "s1", "b.0": undefined });
  });
});

describe("reconnecting", () => {
  it("reconnects after an unexpected close, backing off, and stops after the attempts run out", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    t.last().close(428);
    await settle();
    expect(t.sockets).toHaveLength(2);
    t.last().close(428);
    await settle();
    t.last().close(428);
    await settle();
    expect(t.sockets).toHaveLength(3);
    expect(t.slept).toEqual([100, 200]);
    expect(t.session.status()).toEqual({ state: "failed", code: 428, reason: "reconnects-exhausted" });
  });

  it("reconnects at once when Baileys asks for a restart after pairing", async () => {
    const t = setup();
    await t.session.start();
    t.last().close(515);
    await settle();
    expect(t.sockets).toHaveLength(2);
    expect(t.slept).toEqual([]);
  });

  it("never reconnects a logged-out session, and clears its keys so the next start pairs again", async () => {
    const t = setup();
    await t.session.start();
    t.last().emit("creds.update", {});
    t.last().open();
    await settle();
    t.last().close(401);
    await settle();
    expect(t.sockets).toHaveLength(1);
    expect(t.session.status()).toEqual({ state: "logged-out", code: 401 });
    expect(t.authStore.keys()).toEqual([]);
  });

  it("stops for good when another client replaces the session", async () => {
    const t = setup();
    await t.session.start();
    t.last().close(440);
    await settle();
    expect(t.sockets).toHaveLength(1);
    expect(t.session.status()).toMatchObject({ state: "failed", reason: "replaced" });
  });

  it("stop keeps the keys and ignores the socket's own close; logout unlinks and clears them", async () => {
    const t = setup();
    await t.session.start();
    t.last().emit("creds.update", {});
    t.last().open();
    await settle();
    const first = t.last();
    await t.session.stop();
    first.close(428);
    await settle();
    expect(first.ended).toBe(true);
    expect(t.sockets).toHaveLength(1);
    expect(t.session.status()).toEqual({ state: "stopped" });
    expect(t.authStore.keys()).toContain("creds");

    await t.session.start();
    t.last().open();
    await settle();
    await t.session.logout();
    expect(t.last().loggedOut).toBe(true);
    expect(t.authStore.keys()).toEqual([]);
  });
});

describe("sending", () => {
  it("sends text to the contact's JID and returns the message id", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    expect(await t.session.send(CONTACT, { kind: "TEXT", text: "Olá" })).toEqual({ externalId: "OUT-1" });
    expect(t.last().sent).toEqual([{ jid: `${CONTACT}@s.whatsapp.net`, content: { text: "Olá" } }]);
  });

  it("renders buttons and lists as numbered lines: a personal account has no interactive messages", () => {
    expect(renderOutboundText({ kind: "BUTTONS", text: "Confirma?", buttons: [{ id: "y", title: "Sim" }, { id: "n", title: "Não" }] })).toBe("Confirma?\n\n1. Sim\n2. Não");
    expect(
      renderOutboundText({
        kind: "LIST",
        text: "Escolha",
        buttonLabel: "Ver",
        sections: [{ title: "Pizzas", rows: [{ id: "a", title: "Mussarela", description: "grande" }] }, { rows: [{ id: "b", title: "Calabresa" }] }],
      }),
    ).toBe("Escolha\n\n*Pizzas*\n1. Mussarela — grande\n\n2. Calabresa");
  });

  it("sends a URL button as the text with the URL on its own line: the link is never dropped", async () => {
    const cta = { kind: "CTA_URL", text: "Seu pedido está em preparo.", buttonLabel: "Acompanhar pedido", url: "https://loja.example.test/acompanhar/abc" } as const;
    expect(renderOutboundText(cta)).toBe("Seu pedido está em preparo.\nhttps://loja.example.test/acompanhar/abc");
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send(CONTACT, cta);
    expect(t.last().sent).toEqual([
      { jid: `${CONTACT}@s.whatsapp.net`, content: { text: "Seu pedido está em preparo.\nhttps://loja.example.test/acompanhar/abc" } },
    ]);
  });

  it("refuses with NOT_CONNECTED before the socket opens, and carries the socket's code on a refusal", async () => {
    const t = setup();
    await expect(t.session.send(CONTACT, { kind: "TEXT", text: "x" })).rejects.toMatchObject({ code: "NOT_CONNECTED" });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().sendError = Object.assign(new Error("Connection Closed"), { output: { statusCode: 428 } });
    const failure = await t.session.send(CONTACT, { kind: "TEXT", text: "x" }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChannelSendFailure);
    expect(failure).toMatchObject({ code: "428" });
  });
});

/** A clock the suite moves by hand. */
class TestClock {
  constructor(private at: Date) {}
  now = (): Date => this.at;
  advance(ms: number): void {
    this.at = new Date(this.at.getTime() + ms);
  }
}

/** The events of every delivered envelope, in order. */
const delivered = (bodies: readonly string[]) => bodies.flatMap((body) => parseEnvelope(body));

describe("answering an offered choice by number or title", () => {
  const BUTTONS = { kind: "BUTTONS", text: "Confirma?", buttons: [{ id: "yes", title: "Sim" }, { id: "no", title: "Não" }] } as const;

  it("reads a typed number or title as the tap it stands for, and anything else stays text", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send(CONTACT, BUTTONS);
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "talvez"), inbound("IN-2", " 2. ")] });
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-3", "2")] });
    await settle();
    expect(delivered(t.bodies).map((event) => (event.type === "message" ? event.content : null))).toEqual([
      { kind: "TEXT", text: "talvez" },
      { kind: "INTERACTIVE", replyId: "no", title: "Não" },
      { kind: "TEXT", text: "2" },
    ]);
  });

  it("does not read a number as a tap when nothing was offered, or the offer expired", async () => {
    const clock = new TestClock(AT);
    const t = setup({ now: () => clock.now(), choiceTtlMs: 1000 });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "1")] });
    await t.session.send(CONTACT, BUTTONS);
    clock.advance(1001);
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-2", "1")] });
    await settle();
    expect(delivered(t.bodies).map((event) => (event.type === "message" ? event.content.kind : null))).toEqual(["TEXT", "TEXT"]);
  });

  it("keys the offer by the address the engine stores, for a LID contact too", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send("98765@lid", BUTTONS);
    t.last().emit("messages.upsert", { type: "notify", messages: [{ ...inbound("IN-1", "sim"), key: { remoteJid: "98765@lid", fromMe: false, id: "IN-1" } }] });
    await settle();
    expect(delivered(t.bodies)[0]).toMatchObject({ contactId: "98765@lid", content: { kind: "INTERACTIVE", replyId: "yes" } });
  });
});

describe("which reply an offer maps", () => {
  const BUTTONS = { kind: "BUTTONS", text: "Confirma?", buttons: [{ id: "yes", title: "Sim" }, { id: "no", title: "Não" }] } as const;
  const kinds = (bodies: readonly string[]) => delivered(bodies).flatMap((event) => (event.type === "message" ? [event.content.kind] : []));

  it("keys the offer as the reply's contact is keyed, however the send named it", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send("+55 11 98765-4321", BUTTONS);
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "1")] });
    await t.session.send(`${CONTACT}:12@s.whatsapp.net`, BUTTONS);
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-2", "2")] });
    t.last().sentJidAlt = `${CONTACT}@s.whatsapp.net`;
    await t.session.send("98765@lid", BUTTONS);
    const viaLid = { ...inbound("IN-3", "1"), key: { remoteJid: "98765@lid", remoteJidAlt: `${CONTACT}@s.whatsapp.net`, fromMe: false, id: "IN-3" } };
    t.last().emit("messages.upsert", { type: "notify", messages: [viaLid] });
    await settle();
    expect(kinds(t.bodies)).toEqual(["INTERACTIVE", "INTERACTIVE", "INTERACTIVE"]);
  });

  it("forgets an offer once a later text goes to the contact", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send(CONTACT, BUTTONS);
    await t.session.send(CONTACT, { kind: "TEXT", text: "Quantas unidades?" });
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "2")] });
    await settle();
    expect(kinds(t.bodies)).toEqual(["TEXT"]);
  });

  it("forgets an offer once the owner writes to the contact from the phone", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.send(CONTACT, BUTTONS);
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-1", "Quantas unidades?"), inbound("IN-1", "2")] });
    await settle();
    expect(kinds(t.bodies)).toEqual(["TEXT"]);
  });
});

describe("messages the account sent from another device", () => {
  it("delivers a message typed on the phone as a sent_elsewhere event with its text and id", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-1", "Já vou separar")] });
    await settle();
    expect(delivered(t.bodies)).toEqual([
      { type: "sent_elsewhere", accountId: ACCOUNT, contactId: CONTACT, externalId: "PHONE-1", sentAt: AT, content: { kind: "TEXT", text: "Já vou separar" } },
    ]);
  });

  it("never delivers the echo of a send the session made: after the send resolved", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    const { externalId } = await t.session.send(CONTACT, { kind: "TEXT", text: "Olá" });
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone(externalId, "Olá")] });
    await settle();
    expect(t.bodies).toEqual([]);
  });

  it("never delivers the echo that arrives BEFORE the send resolved, and still delivers a phone message held beside it", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    t.last().beforeSendResolves = (sent) => {
      t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-9", "do celular"), fromPhone(sent.key.id!, "Olá")] });
    };
    await t.session.send(CONTACT, { kind: "TEXT", text: "Olá" });
    await settle();
    expect(delivered(t.bodies).map((event) => (event.type === "sent_elsewhere" ? event.externalId : null))).toEqual(["PHONE-9"]);
  });

  it("releases what it held when the send fails, and delivers it once", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    t.last().beforeSendResolves = () => {
      t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-8", "do celular")] });
      throw new Error("boom");
    };
    await t.session.send(CONTACT, { kind: "TEXT", text: "Olá" }).catch(() => undefined);
    await settle();
    expect(delivered(t.bodies)).toHaveLength(1);
  });

  it("releases a phone message held by a send that never resolves once the max hold passes", async () => {
    const deadlines = manualTimers();
    const t = setup({ timers: deadlines.timers });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().hangSends = true;
    void t.session.send(CONTACT, { kind: "TEXT", text: "Olá" });
    await settle();
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-7", "do celular")] });
    await settle();
    expect(t.bodies).toEqual([]);
    expect(deadlines.delays()).toEqual([30_000]);
    deadlines.expire();
    await settle();
    expect(delivered(t.bodies).map((event) => (event.type === "sent_elsewhere" ? event.externalId : null))).toEqual(["PHONE-7"]);
  });

  it("releases what it holds when the session stops, and holds nothing after", async () => {
    const deadlines = manualTimers();
    const t = setup({ timers: deadlines.timers });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().hangSends = true;
    void t.session.send(CONTACT, { kind: "TEXT", text: "Olá" });
    await settle();
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-7", "do celular")] });
    await t.session.stop();
    await settle();
    expect(delivered(t.bodies).map((event) => (event.type === "sent_elsewhere" ? event.externalId : null))).toEqual(["PHONE-7"]);
    expect(deadlines.delays()).toEqual([]);
  });

  it("stores the phone's message once, as the store's, and keeps the agent's own reply out of it", async () => {
    const t = setup();
    const staff: string[] = [];
    const harness = createHarness({
      adapter: () => createWhatsAppWebAdapter({ sessions: t.session }),
      hooks: { onStaffReply: ({ message }) => void staff.push(message.externalId ?? "") },
    });
    await harness.engine.connect({ tenantId: TENANT, channel: "whatsapp", externalAccountId: ACCOUNT, displayAddress: "+55 11 90000-0000", credential: "unused" });
    await t.session.start();
    t.last().open();
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "Oi")] });
    await settle();
    await harness.engine.receive("whatsapp", t.bodies[0]!);
    await harness.drain();
    const conversation = harness.dump().conversations[0]!;
    t.last().beforeSendResolves = (sent) => t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone(sent.key.id!, "Claro!")] });
    await harness.engine.send({ tenantId: TENANT, conversationId: conversation.id, content: { kind: "TEXT", text: "Claro!" }, author: { kind: "AGENT" } });
    t.last().beforeSendResolves = null;
    t.last().emit("messages.upsert", { type: "notify", messages: [fromPhone("PHONE-1", "Pode vir buscar")] });
    await settle();
    for (const body of t.bodies.slice(1)) await harness.engine.receive("whatsapp", body);
    await harness.drain();
    expect(staff).toEqual(["PHONE-1"]);
    expect(harness.dump().messages.map((message) => [message.authorKind, message.externalId])).toEqual([
      ["CONTACT", "IN-1"],
      ["AGENT", "OUT-1"],
      ["STAFF", "PHONE-1"],
    ]);
  });
});

describe("presence and read marks", () => {
  it("sends presence and read marks to the contact's JID", async () => {
    const t = setup();
    await t.session.start();
    t.last().open();
    await settle();
    await t.session.sendPresence(CONTACT, "composing");
    await t.session.sendPresence("98765@lid", "paused");
    await t.session.markRead(CONTACT, ["IN-1", "IN-2"]);
    await t.session.markRead(CONTACT, []);
    expect(t.last().presence).toEqual([
      { type: "composing", jid: `${CONTACT}@s.whatsapp.net` },
      { type: "paused", jid: "98765@lid" },
    ]);
    expect(t.last().reads).toEqual([
      [
        { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "IN-1", fromMe: false },
        { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "IN-2", fromMe: false },
      ],
    ]);
  });

  it("reports NOT_CONNECTED through onError when the socket is not open, and never throws", async () => {
    const failures: unknown[] = [];
    const t = setup({ onError: (error, where) => void failures.push([where, (error as { code?: string }).code]) });
    await expect(t.session.sendPresence(CONTACT, "composing")).resolves.toBeUndefined();
    await expect(t.session.markRead(CONTACT, ["IN-1"])).resolves.toBeUndefined();
    await t.session.start();
    await t.session.sendPresence(CONTACT, "composing");
    expect(failures).toEqual([["presence", "NOT_CONNECTED"], ["mark-read", "NOT_CONNECTED"], ["presence", "NOT_CONNECTED"]]);
  });

  it("reports a socket failure through onError, and never throws", async () => {
    const failures: unknown[] = [];
    const t = setup({ onError: (_error, where) => void failures.push(where) });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().callError = new Error("closed");
    await expect(t.session.sendPresence(CONTACT, "paused")).resolves.toBeUndefined();
    await expect(t.session.markRead(CONTACT, ["IN-1"])).resolves.toBeUndefined();
    expect(failures).toEqual(["presence", "mark-read"]);
  });
});

describe("reading history on demand", () => {
  const ANCHOR = { externalId: "IN-9", sentAt: AT, fromMe: false };
  const history = (messages: BaileysMessage[], extra: Record<string, unknown> = {}) => ({ messages, syncType: 6, ...extra });
  const earlier = (id: string, seconds: number, text: string, fromMe = false): BaileysMessage => ({ ...inbound(id, text), key: { remoteJid: `${CONTACT}@s.whatsapp.net`, fromMe, id }, messageTimestamp: seconds });


  it("asks the phone for the messages before the anchor and resolves with that chat's, oldest first", async () => {
    const t = setup({ timers: manualTimers().timers });
    await t.session.start();
    t.last().open();
    await settle();
    const pending = t.session.fetchHistory(CONTACT, ANCHOR, 50, 3000);
    await settle();
    expect(t.last().historyCalls).toEqual([{ count: 50, key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "IN-9", fromMe: false }, timestamp: 1794657600 }]);
    t.last().emit(
      "messaging-history.set",
      history([earlier("B", 200, "segundo", true), earlier("A", 100, "primeiro"), { ...earlier("X", 150, "outro"), key: { remoteJid: "5511900000000@s.whatsapp.net", id: "X" } }], { peerDataRequestSessionId: "REQ-1" }),
    );
    expect(await pending).toEqual([
      { externalId: "A", fromMe: false, sentAt: new Date(100_000), text: "primeiro", kind: "text" },
      { externalId: "B", fromMe: true, sentAt: new Date(200_000), text: "segundo", kind: "text" },
    ]);
    // Never the inbox or the engine.
    expect(t.bodies).toEqual([]);
  });

  it("takes an answer that beats the call's own return", async () => {
    const t = setup({ timers: manualTimers().timers });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().beforeHistoryResolves = () => t.last().emit("messaging-history.set", history([earlier("A", 100, "cedo")]));
    expect(await t.session.fetchHistory(CONTACT, ANCHOR, 10, 3000)).toHaveLength(1);
  });

  it("asks for an @lid contact's history at its LID, as is, and finds the answer by either address", async () => {
    const LID = "98765@lid";
    const t = setup({ timers: manualTimers().timers });
    await t.session.start();
    t.last().open();
    await settle();
    const pending = t.session.fetchHistory(LID, ANCHOR, 50, 3000);
    await settle();
    expect(t.last().historyCalls).toEqual([{ count: 50, key: { remoteJid: LID, id: "IN-9", fromMe: false }, timestamp: 1794657600 }]);
    t.last().emit(
      "messaging-history.set",
      history([
        { ...earlier("A", 100, "pelo lid"), key: { remoteJid: LID, fromMe: false, id: "A" } },
        { ...earlier("B", 200, "pelo telefone", true), key: { remoteJid: `${CONTACT}@s.whatsapp.net`, remoteJidAlt: LID, fromMe: true, id: "B" } },
        earlier("X", 150, "outro chat"),
      ]),
    );
    expect(await pending).toEqual([
      { externalId: "A", fromMe: false, sentAt: new Date(100_000), text: "pelo lid", kind: "text" },
      { externalId: "B", fromMe: true, sentAt: new Date(200_000), text: "pelo telefone", kind: "text" },
    ]);
    expect(t.bodies).toEqual([]);
  });

  it("resolves [] when the phone does not answer in time, and drops the late answer", async () => {
    const deadlines = manualTimers();
    const t = setup({ timers: deadlines.timers });
    await t.session.start();
    t.last().open();
    await settle();
    const pending = t.session.fetchHistory(CONTACT, ANCHOR, 10, 50);
    await settle();
    deadlines.expire();
    expect(await pending).toEqual([]);
    t.last().emit("messaging-history.set", history([earlier("A", 100, "tarde")]));
    await settle();
    expect(t.bodies).toEqual([]);
  });

  it("resolves [] without calling the phone when the session is not open, or the request fails", async () => {
    const failures: unknown[] = [];
    const t = setup({ timers: manualTimers().timers, onError: (_error, where) => void failures.push(where) });
    expect(await t.session.fetchHistory(CONTACT, ANCHOR, 10, 50)).toEqual([]);
    await t.session.start();
    expect(await t.session.fetchHistory(CONTACT, ANCHOR, 10, 50)).toEqual([]);
    t.last().open();
    await settle();
    expect(await t.session.fetchHistory(CONTACT, ANCHOR, 0, 50)).toEqual([]);
    t.last().callError = new Error("closed");
    expect(await t.session.fetchHistory(CONTACT, ANCHOR, 10, 50)).toEqual([]);
    expect(failures).toEqual(["history"]);
    expect(t.last().historyCalls).toEqual([]);
  });

  it("resolves [] at the deadline even when the phone's call never settles", async () => {
    const deadlines = manualTimers();
    const t = setup({ timers: deadlines.timers });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().hangHistory = true;
    const pending = t.session.fetchHistory(CONTACT, ANCHOR, 10, 3000);
    await settle();
    expect(deadlines.delays()).toEqual([3000]);
    deadlines.expire();
    expect(await pending).toEqual([]);
  });

  it("resolves [] when the socket closes while waiting", async () => {
    const t = setup({ timers: manualTimers().timers });
    await t.session.start();
    t.last().open();
    await settle();
    const pending = t.session.fetchHistory(CONTACT, ANCHOR, 10, 3000);
    await settle();
    await t.session.stop();
    expect(await pending).toEqual([]);
  });

  it("keeps history out of the inbox: an on-demand answer is never an inbound message", async () => {
    const t = setup({ timers: manualTimers().timers });
    await t.session.start();
    t.last().open();
    await settle();
    t.last().emit("messages.upsert", { type: "append", messages: [earlier("A", 100, "antigo")] });
    t.last().emit("messaging-history.set", history([earlier("A", 100, "antigo")]));
    await settle();
    expect(t.bodies).toEqual([]);
  });
});

describe("media", () => {
  const voice = (id: string, fileLength?: number): BaileysMessage => ({
    key: { remoteJid: `${CONTACT}@s.whatsapp.net`, fromMe: false, id },
    message: { audioMessage: { mimetype: "audio/ogg; codecs=opus", ptt: true, ...(fileLength ? { fileLength } : {}) } },
    messageTimestamp: AT.getTime() / 1000,
  });

  async function opened(download?: () => Promise<Uint8Array>) {
    const ready = setup({}, download);
    await ready.session.start();
    ready.last().open();
    await settle();
    return ready;
  }

  it("downloads a recent voice note by its media id, into memory", async () => {
    const t = await opened();
    t.last().emit("messages.upsert", { type: "notify", messages: [voice("V1")] });
    expect(await t.session.downloadMedia("V1", { maxBytes: 10 })).toEqual({ bytes: new Uint8Array([1, 2, 3]), mimeType: "audio/ogg; codecs=opus", size: 3 });
  });

  it("refuses media it no longer holds, media over the cap (declared or actual), and a download past its deadline", async () => {
    const t = await opened();
    t.last().emit("messages.upsert", { type: "notify", messages: [voice("V1", 999), voice("V2")] });
    await expect(t.session.downloadMedia("missing", { maxBytes: 10 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(t.session.downloadMedia("V1", { maxBytes: 10 })).rejects.toMatchObject({ code: "TOO_LARGE" });
    await expect(t.session.downloadMedia("V2", { maxBytes: 2 })).rejects.toMatchObject({ code: "TOO_LARGE" });

    const slow = await opened(() => new Promise<Uint8Array>(() => undefined));
    slow.last().emit("messages.upsert", { type: "notify", messages: [voice("V3")] });
    const failure = await slow.session.downloadMedia("V3", { maxBytes: 10, timeoutMs: 5 }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChannelMediaFailure);
    expect(failure).toMatchObject({ code: "TIMEOUT" });
  });
});

describe("through the engine", () => {
  it("stores an inbound message as a conversation and answers it through the session", async () => {
    const t = setup();
    const harness = createHarness({ adapter: () => createWhatsAppWebAdapter({ sessions: t.session }) });
    await harness.engine.connect({ tenantId: TENANT, channel: "whatsapp", externalAccountId: ACCOUNT, displayAddress: "+55 11 90000-0000", credential: "unused" });
    await t.session.start();
    t.last().open();
    t.last().emit("messages.upsert", { type: "notify", messages: [inbound("IN-1", "Quero um pedido")] });
    await settle();

    expect(t.bodies).toHaveLength(1);
    await harness.engine.receive("whatsapp", t.bodies[0]!);
    const outcomes = await harness.drain();
    expect(outcomes[0]).toMatchObject({ kind: "processed" });
    const { conversations, messages } = harness.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ contactId: CONTACT, contactName: "Ana Souza", state: "AGENT" });
    expect(messages[0]).toMatchObject({ direction: "INBOUND", body: "Quero um pedido", externalId: "IN-1" });

    const sent = await harness.engine.send({ tenantId: TENANT, conversationId: conversations[0]!.id, content: { kind: "TEXT", text: "Claro!" }, author: { kind: "AGENT" } });
    expect(sent).toMatchObject({ deliveryStatus: "ACCEPTED", externalId: "OUT-1" });
    expect(t.last().sent).toEqual([{ jid: `${CONTACT}@s.whatsapp.net`, content: { text: "Claro!" } }]);
  });

  it("refuses every webhook POST to the channel: inbound comes only from the session", async () => {
    const t = setup();
    const harness = createHarness({ adapter: () => createWhatsAppWebAdapter({ sessions: t.session }) });
    const response = await harness.post(JSON.stringify({ format: "whatsapp-web/1", events: [] }));
    expect(response.status).toBe(401);
  });

  it("serves only the account the session is linked to", async () => {
    const t = setup();
    const adapter = createWhatsAppWebAdapter({ sessions: t.session });
    await expect(adapter.send({ credential: "", accountId: "5599999999999", to: CONTACT, content: { kind: "TEXT", text: "x" } })).rejects.toMatchObject({ code: "NOT_CONNECTED" });
    expect(adapter.handshake({ "hub.mode": "subscribe" })).toBeNull();
  });
});

describe("the package boundary", () => {
  it("never imports Baileys: the host passes the module in", () => {
    // Every source file of the package, as text, through the bundler: no file system call.
    const sources = import.meta.glob<string>(["../../**/*.ts", "!../../**/__tests__/**"], { query: "?raw", import: "default", eager: true });
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    // A real import starts its line (`import … from "baileys"`, `export … from`); a doc comment does not.
    const importing = Object.entries(sources)
      .filter(([, text]) =>
        /^\s*(import|export)\b[^\n]*["'](baileys|@whiskeysockets\/baileys)["']|\bimport\(\s*["'](baileys|@whiskeysockets\/baileys)["']|\brequire\(\s*["'](baileys|@whiskeysockets\/baileys)["']/m.test(text),
      )
      .map(([path]) => path);
    expect(importing).toEqual([]);
  });
});
