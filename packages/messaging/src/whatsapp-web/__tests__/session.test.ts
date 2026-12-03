import { describe, expect, it } from "vitest";

import { ChannelMediaFailure, ChannelSendFailure } from "../../core/channel";
import { createHarness, TENANT } from "../../__tests__/harness";
import { createWhatsAppWebAdapter } from "../adapter";
import { createMemoryAuthStateStore, loadAuthState } from "../auth-state";
import type { BaileysEventMap, BaileysMessage, BaileysModule, BaileysSocket } from "../baileys-port";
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
    return { key: { remoteJid: jid, fromMe: true, id: `OUT-${this.sent.length}` } };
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
