/**
 * The slice of Baileys (`baileys` / `@whiskeysockets/baileys`, v7) this layer
 * uses, typed STRUCTURALLY. The package never imports Baileys: the host passes
 * the module it installed (`import * as baileys from "baileys"`), so a host on
 * the official Cloud adapter never installs it, and the suites drive a fake.
 *
 * Every shape here is what Baileys 7.0.0 declares, narrowed to the fields read.
 * Anything wider is left `unknown` and read defensively.
 */

/** A protobuf `Long`, as Baileys hands timestamps: a number, or `{ low, high }`. */
export type LongLike = number | string | { low: number; high: number; unsigned?: boolean } | null | undefined;

/** `WAMessageKey`: Baileys' `proto.IMessageKey` plus the v7 LID alternates. */
export interface BaileysMessageKey {
  remoteJid?: string | null;
  /** The same chat's other address: the phone-number JID when `remoteJid` is a LID, and back. */
  remoteJidAlt?: string | null;
  fromMe?: boolean | null;
  id?: string | null;
  participant?: string | null;
}

/** `WAMessage` (`proto.IWebMessageInfo`), the fields read. `message` is the raw `proto.IMessage`. */
export interface BaileysMessage {
  key: BaileysMessageKey;
  message?: object | null;
  messageTimestamp?: number | { low: number; high: number } | null;
  pushName?: string | null;
  /** `proto.WebMessageInfo.Status`: 0 ERROR, 1 PENDING, 2 SERVER_ACK, 3 DELIVERY_ACK, 4 READ, 5 PLAYED. */
  status?: number | null;
}

/** One `messages.update` entry. */
export interface BaileysMessageUpdate {
  key: BaileysMessageKey;
  update: { status?: number | null } & Record<string, unknown>;
}

/** The close reason Baileys reports: a Boom, whose `output.statusCode` is the `DisconnectReason`. */
export interface BaileysDisconnect {
  error?: { output?: { statusCode?: number }; message?: string } | Error | null | undefined;
  date?: Date;
}

export interface BaileysConnectionUpdate {
  connection?: "open" | "connecting" | "close";
  lastDisconnect?: BaileysDisconnect;
  qr?: string;
}

/** `messaging-history.set`: a history sync. `syncType` is `proto.HistorySync.HistorySyncType` (6 is ON_DEMAND), a number or its name. */
export interface BaileysHistorySet<Msg extends BaileysMessage = BaileysMessage> {
  messages: Msg[];
  syncType?: number | string | null;
  /** The id `fetchMessageHistory` returned, on the answer to that request. */
  peerDataRequestSessionId?: string | null;
  isLatest?: boolean;
}

/** `WAPresence` values this layer sends. */
export type BaileysPresence = "composing" | "paused";

/** The events this layer listens to, by Baileys' own names. */
export interface BaileysEventMap<Msg extends BaileysMessage = BaileysMessage> {
  "connection.update": BaileysConnectionUpdate;
  "creds.update": Record<string, unknown>;
  "messages.upsert": { messages: Msg[]; type: "notify" | "append" | string };
  "messages.update": BaileysMessageUpdate[];
  "messaging-history.set": BaileysHistorySet<Msg>;
}

/** `SignalKeyStore`: keyed by category, then id. A null value deletes. */
export interface BaileysKeyStore {
  get(type: string, ids: string[]): Promise<Record<string, unknown>>;
  set(data: Record<string, Record<string, unknown>>): Promise<void>;
}

/** `AuthenticationState`, as this layer builds it. `creds` and every key are Baileys' own values, opaque here. */
export interface BaileysAuthState {
  creds: object;
  keys: BaileysKeyStore;
}

/** The socket `makeWASocket` returns, the members used. */
/** `Msg` is Baileys' own `WAMessage`, inferred from the module: messages go back to Baileys as they came. */
export interface BaileysSocket<Msg extends BaileysMessage = BaileysMessage> {
  ev: {
    on<E extends keyof BaileysEventMap>(event: E, listener: (data: BaileysEventMap<Msg>[E]) => void): void;
  };
  /** The linked account, once open: `id` is `5511999999999:12@s.whatsapp.net`. */
  user?: { id?: string | null | undefined } | null | undefined;
  sendMessage(jid: string, content: { text: string }): Promise<Msg | undefined>;
  /** `sendPresenceUpdate(type, toJid?)`: "digitando…" (`composing`) or its end (`paused`) in one chat. */
  sendPresenceUpdate(type: BaileysPresence, toJid?: string): Promise<void>;
  /** `readMessages(keys)`: marks those messages read (blue ticks). */
  readMessages(keys: BaileysMessageKey[]): Promise<void>;
  /**
   * `fetchMessageHistory(count, oldestMsgKey, oldestMsgTimestamp)`: asks the phone for up to `count` messages
   * before that one. Returns the request id; the answer arrives on `messaging-history.set`.
   */
  fetchMessageHistory(count: number, oldestMsgKey: BaileysMessageKey, oldestMsgTimestamp: number): Promise<string>;
  requestPairingCode(phoneNumber: string): Promise<string>;
  logout(msg?: string): Promise<void>;
  end(error: Error | undefined): Promise<void> | void;
  /** Asks the phone to re-upload expired media; passed to `downloadMediaMessage`. */
  updateMediaMessage?(message: Msg): Promise<Msg>;
}

/** Baileys' `ILogger`: pino satisfies it. */
export interface BaileysLogger {
  level: string;
  child(obj: Record<string, unknown>): BaileysLogger;
  trace(obj: unknown, msg?: string): void;
  debug(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

/** The members of the Baileys MODULE this layer calls. `import * as baileys from "baileys"` satisfies it. */
/**
 * `Auth` is Baileys' own `AuthenticationState` and `Msg` its `WAMessage`, inferred from the module the
 * host passes. The layer builds it from the host's store, where the values are
 * Baileys' own, serialized by its `BufferJSON`.
 */
export interface BaileysModule<Auth = BaileysAuthState, Msg extends BaileysMessage = BaileysMessage> {
  makeWASocket(config: {
    auth: Auth;
    logger?: BaileysLogger;
    browser?: [string, string, string];
    markOnlineOnConnect?: boolean;
    syncFullHistory?: boolean;
  }): BaileysSocket<Msg>;
  initAuthCreds(): object;
  BufferJSON: {
    replacer(key: string, value: unknown): unknown;
    reviver(key: string, value: unknown): unknown;
  };
  downloadMediaMessage(
    message: Msg,
    type: "buffer",
    options: Record<string, unknown>,
    ctx?: { logger?: BaileysLogger; reuploadRequest?: (message: Msg) => Promise<Msg> },
  ): Promise<Uint8Array>;
  /** Optional: rebuilds an app-state sync key read back from storage (Baileys' own file store does). */
  proto?: { Message?: { AppStateSyncKeyData?: { fromObject(value: unknown): unknown } } };
}

/** Baileys' `DisconnectReason` values this layer acts on. */
export const DISCONNECT = {
  /** The phone unlinked this device, or the session was logged out: never reconnect. */
  loggedOut: 401,
  /** Another client took the session over. Reconnecting would fight it: stop. */
  connectionReplaced: 440,
  /** The account is banned or the session is unusable: stop. */
  forbidden: 403,
  /** Baileys asks for a fresh socket right after pairing: reconnect at once. */
  restartRequired: 515,
} as const;

/** The close's `DisconnectReason`, or null when Baileys gave none. */
export function disconnectCode(disconnect: BaileysDisconnect | undefined): number | null {
  const error = disconnect?.error;
  if (!error || typeof error !== "object" || !("output" in error)) return null;
  const code = error.output?.statusCode;
  return typeof code === "number" ? code : null;
}
