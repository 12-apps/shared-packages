import { ChannelSendFailure, type ChannelMedia } from "../core/channel";
import type { NormalizedEvent, OutboundContent } from "../core/types";
import { clearAuthState, loadAuthState, type AuthStateStore } from "./auth-state";
import {
  DISCONNECT,
  disconnectCode,
  type BaileysAuthState,
  type BaileysConnectionUpdate,
  type BaileysLogger,
  type BaileysMessage,
  type BaileysModule,
  type BaileysSocket,
} from "./baileys-port";
import { encodeEnvelope } from "./envelope";
import { AudioCache, downloadAudio } from "./media";
import { addressJid, jidUser, normalizeUpdates, normalizeUpsert } from "./normalize";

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
   * Called in socket order, one at a time. A socket does not redeliver, so a
   * throw is reported through `onError` and that body is lost.
   */
  deliver(rawBody: string): Promise<unknown>;
  /** Every status change. Show the QR or the pairing code from here. */
  onStatus?(status: WhatsAppWebStatus): void;
  /** A failure the session could not hand to a caller: a delivery or a creds save. Never carries a key. */
  onError?(error: unknown, where: "deliver" | "save-creds" | "pairing-code"): void;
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
  /** For tests. */
  now?(): Date;
  sleep?(ms: number): Promise<void>;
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
  /** Download a recent inbound audio by its media id (the message id). Throws `ChannelMediaFailure`. */
  downloadMedia(mediaId: string, options: { maxBytes: number; timeoutMs?: number }): Promise<ChannelMedia>;
}

/**
 * The text a personal account sends for an outbound message. Reply buttons
 * and lists are a Business API feature: here their choices become numbered
 * lines under the text, and the contact's answer arrives as TEXT.
 */
export function renderOutboundText(content: OutboundContent): string {
  if (content.kind === "TEXT") return content.text;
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

  constructor(private readonly config: WhatsAppWebSessionConfig<Auth, Msg>) {
    this.audio = new AudioCache(config.mediaCacheSize ?? 200);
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
    const sent = await sock.sendMessage(addressJid(to), { text: renderOutboundText(content) }).catch((error: unknown) => {
      const code = disconnectCode({ error: error as Error });
      throw new ChannelSendFailure(code === null ? "SEND_FAILED" : String(code), "the WhatsApp Web socket refused the send");
    });
    const externalId = sent?.key?.id;
    if (!externalId) throw new ChannelSendFailure("NO_MESSAGE_ID", "the WhatsApp Web socket returned no message id");
    return { externalId };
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
      this.deliver(normalizeUpsert(account, upsert, this.config.optOutKeywords ? { optOutKeywords: this.config.optOutKeywords } : {}));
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
