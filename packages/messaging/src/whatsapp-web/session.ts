import { ChannelSendFailure, type ChannelMedia } from "../core/channel";
import { ctaUrlFallbackText } from "../core/cta-url";
import type { NormalizedEvent, OutboundContent } from "../core/types";
import { clearAuthState, loadAuthState, type AuthStateStore } from "./auth-state";
import {
  DISCONNECT,
  disconnectCode,
  type BaileysAuthState,
  type BaileysConnectionUpdate,
  type BaileysLogger,
  type BaileysMessage,
  type BaileysMessageKey,
  type BaileysModule,
  type BaileysSocket,
} from "./baileys-port";
import { applyChoices, ChoiceMemory } from "./choices";
import { encodeEnvelope } from "./envelope";
import { HistoryRequests, type HistoryAnchor, type WhatsAppWebHistoryMessage } from "./history";
import { OwnSends } from "./own-sends";
import { AudioCache, downloadAudio } from "./media";
import { addressJid, jidUser, normalizeSentElsewhere, normalizeUpdates, normalizeUpsert, replyAddress } from "./normalize";
import type { WhatsAppWebTimers } from "./timers";

/**
 * ONE linked WhatsApp account, over Baileys: the socket, its pairing, its
 * reconnects, and the bridge to the engine.
 *
 * Inbound, the session normalizes every live socket event and hands the host
 * a raw body (`deliver`) that the host stores through `engine.receive(channel,
 * rawBody)`, exactly as the webhook edge does for the Cloud API: the inbox,
 * the processing job and the reconciliation sweep are the same. Outbound,
 * the adapter sends through the session's socket.
 */

/** Where the session stands. `qr` and `pairing-code` wait for the person to link the device on their phone. */
export type WhatsAppWebStatus =
  | { state: "idle" }
  | { state: "connecting" }
  /** Show `qr` as a QR code; WhatsApp › Linked devices › Link a device. It rotates: a new status replaces it. */
  | { state: "qr"; qr: string }
  /** Type `code` on the phone: WhatsApp › Linked devices › Link with phone number. */
  | { state: "pairing-code"; code: string }
  | { state: "open"; accountId: string }
  | { state: "reconnecting"; attempt: number; code: number | null }
  /** The phone unlinked this device (or WhatsApp logged it out). The keys were cleared: the next start pairs again. */
  | { state: "logged-out"; code: number | null }
  /** Stopped for good: another client took the session (440), the account is refused (403), or reconnects ran out. */
  | { state: "failed"; code: number | null; reason: "replaced" | "forbidden" | "reconnects-exhausted" | "start-failed" }
  | { state: "stopped" };

export interface WhatsAppWebSessionConfig<Auth = BaileysAuthState, Msg extends BaileysMessage = BaileysMessage> {
  /** The Baileys module the host installed: `import * as baileys from "baileys"`. */
  baileys: BaileysModule<Auth, Msg>;
  /** Where the linked device's keys live. The host's: see {@link AuthStateStore}. */
  authStore: AuthStateStore;
  /**
   * Store one inbound raw body: `(rawBody) => engine.receive(channel, rawBody)`.
   * Called one at a time, in socket order, except that a phone-sent message held
   * while a send was in flight comes when it is judged (see the README). A socket
   * does not redeliver, so a throw is reported through `onError` and that body is lost.
   */
  deliver(rawBody: string): Promise<unknown>;
  /** Every status change. Show the QR or the pairing code from here. */
  onStatus?(status: WhatsAppWebStatus): void;
  /** A failure the session could not hand to a caller: a delivery or a creds save. Never carries a key. */
  onError?(error: unknown, where: "deliver" | "save-creds" | "pairing-code" | "presence" | "mark-read" | "history"): void;
  /** Pair with a code typed on the phone instead of a QR: the account's number, digits with country code. */
  pairingPhoneNumber?: string;
  /** Opt-out words, as the Cloud adapter's `optOutKeywords`. */
  optOutKeywords?: readonly string[];
  /** A pino-compatible logger for Baileys. Default: Baileys' own. */
  logger?: BaileysLogger;
  /** How the linked device is named on the phone: `[client, browser, version]`. */
  browser?: [string, string, string];
  /** Reconnects after an unexpected close. Default 5 attempts, from 2 s, doubling. */
  reconnect?: { maxAttempts?: number; delayMs?: number };
  /** How many recent audio messages are kept in memory for `downloadMedia`. Default 200. */
  mediaCacheSize?: number;
  /** How many contacts' last offered choices are kept to read a typed "1" as a tap. Default 500. */
  choiceMemorySize?: number;
  /** How long offered choices stay answerable by number or title. Default 2 hours. */
  choiceTtlMs?: number;
  /** For tests. */
  now?(): Date;
  sleep?(ms: number): Promise<void>;
  /** The deadlines (a history request's, an echo-suspect's 30 s hold). Default: the global timers. For tests. */
  timers?: WhatsAppWebTimers;
}

export interface WhatsAppWebSession {
  /** Open the socket: resume the stored device, or pair a new one. Idempotent while running. */
  start(): Promise<void>;
  /** Close the socket and keep the keys: `start` resumes without pairing. */
  stop(): Promise<void>;
  /** Unlink this device on WhatsApp and clear its keys. */
  logout(): Promise<void>;
  status(): WhatsAppWebStatus;
  /** The linked account's digits once open (`5511987654321`), else null. */
  accountId(): string | null;
  /** Send one message. Throws `ChannelSendFailure`. */
  send(to: string, content: OutboundContent): Promise<{ externalId: string }>;
  /**
   * Show "digitando…" (`composing`) or its end (`paused`) to one contact. Fire and forget: it never
   * rejects. A failure goes to `onError` (`presence`); a session that is not open reports `NOT_CONNECTED` there.
   */
  sendPresence(contactId: string, state: "composing" | "paused"): Promise<void>;
  /** Mark messages of one contact read, by their ids. Same failure rules as `sendPresence` (`mark-read`). */
  markRead(contactId: string, externalIds: readonly string[]): Promise<void>;
  /**
   * Read up to `count` messages of one chat that came BEFORE `anchor`, from the phone, on demand. Text only, both
   * sides, media as a placeholder `kind`, oldest first. Nothing is stored here or delivered to the engine. Resolves
   * `[]` when the session is not open, the phone does not answer within `timeoutMs`, or the call fails (`history`);
   * a late answer is dropped.
   */
  fetchHistory(contactId: string, anchor: HistoryAnchor, count: number, timeoutMs: number): Promise<WhatsAppWebHistoryMessage[]>;
  /** Download a recent inbound audio by its media id (the message id). Throws `ChannelMediaFailure`. */
  downloadMedia(mediaId: string, options: { maxBytes: number; timeoutMs?: number }): Promise<ChannelMedia>;
}

/**
 * The text a personal account sends for an outbound message. Reply buttons
 * and lists are a Business API feature: here their choices become numbered
 * lines under the text, and the contact's answer arrives as TEXT. A URL
 * button becomes the URL on its own line under the text.
 */
export function renderOutboundText(content: OutboundContent): string {
  if (content.kind === "TEXT") return content.text;
  if (content.kind === "CTA_URL") return ctaUrlFallbackText(content);
  if (content.kind === "BUTTONS") return [content.text, "", ...content.buttons.map((button, i) => `${i + 1}. ${button.title}`)].join("\n");
  let n = 0;
  const sections = content.sections.map((section) => [
    "",
    ...(section.title ? [`*${section.title}*`] : []),
    ...section.rows.map((row) => `${++n}. ${row.title}${row.description ? ` — ${row.description}` : ""}`),
  ]);
  return [content.text, ...sections.flat()].join("\n");
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The close codes after which the session stops for good, and how it reports each. */
const TERMINAL: Readonly<Record<number, Extract<WhatsAppWebStatus, { state: "failed" }>["reason"]>> = {
  [DISCONNECT.connectionReplaced]: "replaced",
  [DISCONNECT.forbidden]: "forbidden",
};

class BaileysSession<Auth, Msg extends BaileysMessage> implements WhatsAppWebSession {
  private socket: BaileysSocket<Msg> | null = null;
  private current: WhatsAppWebStatus = { state: "idle" };
  private account: string | null = null;
  private attempts = 0;
  private stopping = false;
  private pairingRequested = false;
  private deliveries: Promise<void> = Promise.resolve();
  private readonly audio: AudioCache<Msg>;
  private readonly choices: ChoiceMemory;
  private readonly history: HistoryRequests;
  private readonly ownSends: OwnSends;

  constructor(private readonly config: WhatsAppWebSessionConfig<Auth, Msg>) {
    this.history = new HistoryRequests(config.timers);
    this.ownSends = new OwnSends((events) => this.deliver(applyChoices(this.choices, events)), config.timers ? { timers: config.timers } : {});
    this.audio = new AudioCache(config.mediaCacheSize ?? 200);
    this.choices = new ChoiceMemory({
      ...(config.choiceMemorySize !== undefined ? { maxContacts: config.choiceMemorySize } : {}),
      ...(config.choiceTtlMs !== undefined ? { ttlMs: config.choiceTtlMs } : {}),
      now: () => (config.now ?? (() => new Date()))(),
    });
  }

  status = (): WhatsAppWebStatus => this.current;
  accountId = (): string | null => this.account;

  async start(): Promise<void> {
    if (this.socket) return;
    this.stopping = false;
    this.attempts = 0;
    this.pairingRequested = false;
    try {
      await this.open();
    } catch (error) {
      this.socket = null;
      this.setStatus({ state: "failed", code: null, reason: "start-failed" });
      throw error;
    }
  }

  async stop(): Promise<void> {
    const sock = this.detach();
    if (sock) await sock.end(undefined);
    this.setStatus({ state: "stopped" });
  }

  async logout(): Promise<void> {
    const sock = this.detach();
    if (sock) await sock.logout();
    await clearAuthState(this.config.authStore);
    this.setStatus({ state: "logged-out", code: null });
  }

  async send(to: string, content: OutboundContent): Promise<{ externalId: string }> {
    const sock = this.socket;
    if (!sock || this.current.state !== "open") throw new ChannelSendFailure("NOT_CONNECTED", "the WhatsApp Web session is not open");
    const { externalId, key } = await this.ownSends.track(() => this.dispatch(sock, to, content));
    const contact = replyAddress(to, key);
    if (contact) this.choices.offer(contact, content);
    return { externalId };
  }

  private async dispatch(sock: BaileysSocket<Msg>, to: string, content: OutboundContent): Promise<{ externalId: string; key: BaileysMessageKey }> {
    const sent = await sock.sendMessage(addressJid(to), { text: renderOutboundText(content) }).catch((error: unknown) => {
      const code = disconnectCode({ error: error as Error });
      throw new ChannelSendFailure(code === null ? "SEND_FAILED" : String(code), "the WhatsApp Web socket refused the send");
    });
    const externalId = sent?.key?.id;
    if (!externalId) throw new ChannelSendFailure("NO_MESSAGE_ID", "the WhatsApp Web socket returned no message id");
    return { externalId, key: sent?.key ?? {} };
  }

  sendPresence(contactId: string, state: "composing" | "paused"): Promise<void> {
    return this.fireAndForget("presence", (sock) => sock.sendPresenceUpdate(state, addressJid(contactId)));
  }

  markRead(contactId: string, externalIds: readonly string[]): Promise<void> {
    if (externalIds.length === 0) return Promise.resolve();
    const remoteJid = addressJid(contactId);
    return this.fireAndForget("mark-read", (sock) => sock.readMessages(externalIds.map((id) => ({ remoteJid, id, fromMe: false }))));
  }

  /** One call on the open socket whose failure is reported, never thrown. */
  private async fireAndForget(where: "presence" | "mark-read", call: (sock: BaileysSocket<Msg>) => Promise<void>): Promise<void> {
    const sock = this.socket;
    try {
      if (!sock || this.current.state !== "open") throw new ChannelSendFailure("NOT_CONNECTED", "the WhatsApp Web session is not open");
      await call(sock);
    } catch (error) {
      this.config.onError?.(error, where);
    }
  }

  async fetchHistory(contactId: string, anchor: HistoryAnchor, count: number, timeoutMs: number): Promise<WhatsAppWebHistoryMessage[]> {
    const sock = this.socket;
    if (!sock || this.current.state !== "open" || count <= 0) return [];
    const key = { remoteJid: addressJid(contactId), id: anchor.externalId, fromMe: anchor.fromMe };
    const call = () => sock.fetchMessageHistory(count, key, Math.floor(anchor.sentAt.getTime() / 1000));
    return this.history.fetch(contactId, count, timeoutMs, call, (error) => this.config.onError?.(error, "history"));
  }

  downloadMedia(mediaId: string, options: { maxBytes: number; timeoutMs?: number }): Promise<ChannelMedia> {
    const sock = this.socket;
    return downloadAudio({
      baileys: this.config.baileys,
      message: this.audio.get(mediaId),
      maxBytes: options.maxBytes,
      timeoutMs: options.timeoutMs,
      logger: this.config.logger,
      reupload: sock?.updateMediaMessage ? (message: Msg) => sock.updateMediaMessage!(message) : undefined,
    });
  }

  // ── The socket ──────────────────────────────────────────────────────────

  private detach(): BaileysSocket<Msg> | null {
    this.stopping = true;
    const sock = this.socket;
    this.socket = null;
    this.account = null;
    this.history.flush();
    this.ownSends.reset();
    return sock;
  }

  private setStatus(status: WhatsAppWebStatus): void {
    this.current = status;
    this.config.onStatus?.(status);
  }

  private async open(): Promise<void> {
    this.setStatus({ state: "connecting" });
    const { state, saveCreds } = await loadAuthState(this.config.baileys, this.config.authStore);
    const sock = this.config.baileys.makeWASocket({
      // The ONE boundary cast: the store holds Baileys' own values, which its key store types per category.
      auth: state as Auth,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      ...(this.config.logger ? { logger: this.config.logger } : {}),
      ...(this.config.browser ? { browser: this.config.browser } : {}),
    });
    this.socket = sock;
    sock.ev.on("creds.update", () => {
      saveCreds().catch((error: unknown) => this.config.onError?.(error, "save-creds"));
    });
    sock.ev.on("connection.update", (update) => {
      if (sock === this.socket) void this.onConnection(sock, update);
    });
    sock.ev.on("messages.upsert", (upsert) => {
      const account = this.linked(sock);
      if (!account) return;
      if (upsert.type === "notify") upsert.messages.forEach((message) => this.audio.remember(message));
      const options = this.config.optOutKeywords ? { optOutKeywords: this.config.optOutKeywords } : {};
      // One message at a time: a phone message clears an offer only for the replies that come after it.
      const events = upsert.messages.flatMap((message) => {
        const one = { type: upsert.type, messages: [message] };
        return [...normalizeUpsert(account, one, options), ...this.ownSends.accept(normalizeSentElsewhere(account, one))];
      });
      this.deliver(applyChoices(this.choices, events));
    });
    sock.ev.on("messaging-history.set", (set) => {
      if (sock === this.socket) this.history.answer(set);
    });
    sock.ev.on("messages.update", (updates) => {
      const account = this.linked(sock);
      if (account) this.deliver(normalizeUpdates(account, updates, (this.config.now ?? (() => new Date()))()));
    });
  }

  /** The account a CURRENT socket is linked to: from the open event, or its own user while still opening. */
  private linked(sock: BaileysSocket<Msg>): string | null {
    if (sock !== this.socket) return null;
    return this.account ?? (sock.user?.id ? jidUser(sock.user.id) : null);
  }

  /** Hand one body to the host, after every earlier one: a socket's order is kept. */
  private deliver(events: NormalizedEvent[]): void {
    if (events.length === 0) return;
    const body = encodeEnvelope(events);
    this.deliveries = this.deliveries.then(() =>
      this.config.deliver(body).then(
        () => undefined,
        (error: unknown) => this.config.onError?.(error, "deliver"),
      ),
    );
  }

  private async onConnection(sock: BaileysSocket<Msg>, update: BaileysConnectionUpdate): Promise<void> {
    if (update.qr) await this.onQr(sock, update.qr);
    if (update.connection === "open") {
      this.attempts = 0;
      this.account = sock.user?.id ? jidUser(sock.user.id) : null;
      this.setStatus(this.account ? { state: "open", accountId: this.account } : { state: "connecting" });
    } else if (update.connection === "close") {
      await this.onClose(disconnectCode(update.lastDisconnect));
    }
  }

  private async onQr(sock: BaileysSocket<Msg>, qr: string): Promise<void> {
    const phone = this.config.pairingPhoneNumber;
    if (!phone) return this.setStatus({ state: "qr", qr });
    if (this.pairingRequested) return;
    this.pairingRequested = true;
    try {
      this.setStatus({ state: "pairing-code", code: await sock.requestPairingCode(phone.replace(/\D/g, "")) });
    } catch (error) {
      this.pairingRequested = false;
      this.config.onError?.(error, "pairing-code");
    }
  }

  private async onClose(code: number | null): Promise<void> {
    this.socket = null;
    this.account = null;
    this.history.flush();
    this.ownSends.reset();
    if (this.stopping) return this.setStatus({ state: "stopped" });
    if (code === DISCONNECT.loggedOut) {
      await clearAuthState(this.config.authStore);
      return this.setStatus({ state: "logged-out", code });
    }
    const terminal = code === null ? undefined : TERMINAL[code];
    if (terminal) return this.setStatus({ state: "failed", code, reason: terminal });
    if (code !== DISCONNECT.restartRequired && !(await this.backOff(code))) return;
    await this.open();
  }

  /** Wait before a reconnect; false when the attempts ran out or the session was stopped meanwhile. */
  private async backOff(code: number | null): Promise<boolean> {
    const maxAttempts = this.config.reconnect?.maxAttempts ?? 5;
    this.attempts += 1;
    if (this.attempts > maxAttempts) {
      this.setStatus({ state: "failed", code, reason: "reconnects-exhausted" });
      return false;
    }
    this.setStatus({ state: "reconnecting", attempt: this.attempts, code });
    await (this.config.sleep ?? defaultSleep)((this.config.reconnect?.delayMs ?? 2_000) * 2 ** (this.attempts - 1));
    if (!this.stopping) return true;
    this.setStatus({ state: "stopped" });
    return false;
  }
}

/** One linked WhatsApp account over Baileys. Nothing connects until `start()`. */
export function createWhatsAppWebSession<Auth, Msg extends BaileysMessage>(config: WhatsAppWebSessionConfig<Auth, Msg>): WhatsAppWebSession {
  return new BaileysSession(config);
}
