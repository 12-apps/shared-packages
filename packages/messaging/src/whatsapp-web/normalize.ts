import type { InboundContent, NormalizedEvent, ReceiptStatus, SentElsewhereEvent, StatusEvent } from "../core/types";
import { DEFAULT_OPT_OUT_KEYWORDS, isOptOutText } from "../whatsapp/opt-out";
import type { BaileysMessage, BaileysMessageKey, BaileysMessageUpdate, LongLike } from "./baileys-port";

/**
 * Baileys' socket events → the engine's normalized events: the SAME
 * `NormalizedEvent`s the Cloud webhook's parser produces, so the inbox, the
 * dedupe, the conversations and the retention cannot tell the transports apart.
 *
 * Read defensively: an unknown shape is skipped, never thrown on. What is
 * left out, on purpose:
 * - groups, broadcast lists, Status and channels (`@g.us`, `@broadcast`,
 *   `@newsletter`): the engine's conversation is one contact;
 * - messages the account sent itself (`fromMe`) are NOT inbound: `normalizeUpsert`
 *   drops them, and `normalizeSentElsewhere` reads them as a separate event (the
 *   session drops the echo of its own sends before it hands them on);
 * - history sync (`messages.upsert` of type `append`, `messaging-history.set`):
 *   only live messages reach the inbox; on-demand history never leaves the session;
 * - protocol messages (a deletion, an edit, a key distribution).
 */

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);

const PN_SUFFIX = "@s.whatsapp.net";
const LID_SUFFIX = "@lid";

/** A JID's user part, without the device (`5511…:12@s.whatsapp.net` → `5511…`). */
export function jidUser(jid: string): string {
  const user = jid.slice(0, jid.indexOf("@") >= 0 ? jid.indexOf("@") : jid.length);
  const colon = user.indexOf(":");
  return colon >= 0 ? user.slice(0, colon) : user;
}

/**
 * The contact's address, as the engine stores it. A phone-number JID becomes
 * its digits (`5511987654321`), the same address the Cloud API's `wa_id` is.
 * A contact WhatsApp only names by a LID keeps the whole LID JID
 * (`123456@lid`): the send path routes it back as is. Null for anything that
 * is not one person.
 */
export function contactAddress(key: BaileysMessageKey): string | null {
  const candidates = [key.remoteJid, key.remoteJidAlt].filter((jid): jid is string => typeof jid === "string");
  const pn = candidates.find((jid) => jid.endsWith(PN_SUFFIX));
  if (pn) return jidUser(pn) || null;
  const lid = candidates.find((jid) => jid.endsWith(LID_SUFFIX));
  return lid ? `${jidUser(lid)}${LID_SUFFIX}` : null;
}

/** The JID a send goes to, for an address `contactAddress` produced (or plain digits). */
export function addressJid(address: string): string {
  if (address.includes("@")) return address;
  const digits = address.replace(/\D/g, "");
  return `${digits}${PN_SUFFIX}`;
}

/**
 * The address a contact's reply to a send will carry, keyed as {@link contactAddress} keys an inbound message:
 * `+55 11 98765-4321`, `5511987654321` and `5511987654321:12@s.whatsapp.net` are all `5511987654321`, and a LID
 * the socket reports beside its phone-number JID (`sentKey.remoteJidAlt`) is that number. Null when it is not one person.
 */
export function replyAddress(to: string, sentKey?: BaileysMessageKey | null): string | null {
  return contactAddress({ remoteJid: addressJid(to), remoteJidAlt: sentKey?.remoteJidAlt ?? null });
}

/** A protobuf Long (a timestamp in seconds, a byte length) as a positive number, or null. */
export function longNumber(value: LongLike): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value === "string") return longNumber(Number(value));
  if (isObject(value) && typeof value.low === "number" && typeof value.high === "number") {
    return longNumber(value.high * 2 ** 32 + (value.low >>> 0));
  }
  return null;
}

/** Wrappers whose inner `message` is the real content. */
const WRAPPERS = ["ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension", "documentWithCaptionMessage", "editedMessage"];
/** Fields of a message that are never its content. */
const NOT_CONTENT = new Set(["messageContextInfo", "senderKeyDistributionMessage"]);
/** Content that is not a message a person reads: skipped whole. */
const SKIPPED = new Set(["protocolMessage", "reactionMessage", "pollUpdateMessage", "keepInChatMessage"]);

/** A message's real content, out of its ephemeral, view-once or edit wrappers. `{}` for anything else. */
export function unwrapMessage(message: unknown): Json {
  if (!isObject(message)) return {};
  for (const wrapper of WRAPPERS) {
    const inner = message[wrapper];
    if (isObject(inner) && isObject(inner.message)) return unwrapMessage(inner.message);
  }
  return message;
}

type Reader = (body: unknown) => InboundContent | null;

const interactive = (replyId: unknown, title: unknown): InboundContent | null =>
  text(replyId) ? { kind: "INTERACTIVE", replyId: replyId as string, title: text(title) ?? "" } : null;

/** How each content type a person reads is read. A type not listed is OTHER. */
const READERS: Readonly<Record<string, Reader>> = {
  conversation: (body) => (text(body) ? { kind: "TEXT", text: body as string } : null),
  extendedTextMessage: (body) => (isObject(body) && text(body.text) ? { kind: "TEXT", text: body.text as string } : null),
  buttonsResponseMessage: (body) => (isObject(body) ? interactive(body.selectedButtonId, body.selectedDisplayText) : null),
  templateButtonReplyMessage: (body) => (isObject(body) ? interactive(body.selectedId, body.selectedDisplayText) : null),
  listResponseMessage: (body) =>
    isObject(body) && isObject(body.singleSelectReply) ? interactive(body.singleSelectReply.selectedRowId, body.title) : null,
  // The media id is filled with the message id by the caller.
  audioMessage: (body) => (isObject(body) ? { kind: "AUDIO", mediaId: "", mimeType: text(body.mimetype) } : null),
};

/** The message's content, or null to skip it. */
export function contentOf(raw: unknown): InboundContent | null {
  const message = unwrapMessage(raw);
  const type = Object.keys(message).find((key) => !NOT_CONTENT.has(key) && message[key] !== null && message[key] !== undefined);
  if (!type || SKIPPED.has(type)) return null;
  const reader = READERS[type];
  return reader ? reader(message[type]) : { kind: "OTHER", channelType: type.replace(/Message$/, "") || type };
}

export interface NormalizeOptions {
  /** The whole-message words that opt a contact out. Default: the Cloud adapter's. */
  optOutKeywords?: readonly string[];
}

/** One message → its inbound event, or null when it is not one a contact sent to this account. */
function inboundEvent(accountId: string, message: BaileysMessage, keywords: readonly string[]): NormalizedEvent | null {
  if (!isObject(message) || !isObject(message.key) || message.key.fromMe) return null;
  const id = text(message.key.id);
  const contactId = contactAddress(message.key);
  const seconds = longNumber(message.messageTimestamp);
  const content = contentOf(message.message);
  if (!id || !contactId || seconds === null || !content) return null;
  return {
    type: "message",
    accountId,
    contactId,
    contactName: text(message.pushName),
    externalId: id,
    sentAt: new Date(seconds * 1000),
    // An audio's media id is the message's own id: the session keeps the message to download it.
    content: content.kind === "AUDIO" ? { ...content, mediaId: id } : content,
    optOut: content.kind === "TEXT" && isOptOutText(content.text, keywords),
  };
}

/** One live `messages.upsert` → inbound message events. `accountId` is the linked account's digits. */
export function normalizeUpsert(
  accountId: string,
  upsert: { messages: readonly BaileysMessage[]; type: string },
  options: NormalizeOptions = {},
): NormalizedEvent[] {
  if (upsert.type !== "notify") return [];
  const keywords = options.optOutKeywords ?? DEFAULT_OPT_OUT_KEYWORDS;
  return upsert.messages.map((message) => inboundEvent(accountId, message, keywords)).filter((event): event is NormalizedEvent => event !== null);
}

/** What a message the account sent from another device carried: its text, or `OTHER` for anything else (never media keys). */
function sentContent(raw: unknown): InboundContent | null {
  const content = contentOf(raw);
  if (!content) return null;
  if (content.kind === "AUDIO") return { kind: "OTHER", channelType: "audio" };
  return content.kind === "INTERACTIVE" ? { kind: "TEXT", text: content.title } : content;
}

/** One message → the event for a message the account sent itself, or null when it is not one a person sent to one contact. */
function sentElsewhereEvent(accountId: string, message: BaileysMessage): SentElsewhereEvent | null {
  if (!isObject(message) || !isObject(message.key) || !message.key.fromMe) return null;
  const id = text(message.key.id);
  const contactId = contactAddress(message.key);
  const seconds = longNumber(message.messageTimestamp);
  const content = sentContent(message.message);
  if (!id || !contactId || seconds === null || !content) return null;
  return { type: "sent_elsewhere", accountId, contactId, externalId: id, sentAt: new Date(seconds * 1000), content };
}

/**
 * One live `messages.upsert` → events for the messages the account sent itself
 * (from another device, or the echo of one of this session's own sends: the
 * CALLER tells them apart by id). `accountId` is the linked account's digits.
 */
export function normalizeSentElsewhere(accountId: string, upsert: { messages: readonly BaileysMessage[]; type: string }): SentElsewhereEvent[] {
  if (upsert.type !== "notify") return [];
  return upsert.messages.map((message) => sentElsewhereEvent(accountId, message)).filter((event): event is SentElsewhereEvent => event !== null);
}

/** `proto.WebMessageInfo.Status` → a receipt. PENDING (1) and unknown values are not receipts. */
export function receiptOf(status: unknown): ReceiptStatus | null {
  switch (status) {
    case 0:
      return "FAILED";
    case 2:
      return "SENT";
    case 3:
      return "DELIVERED";
    case 4:
    case 5:
      return "READ";
    default:
      return null;
  }
}

/** One `messages.update` → receipts for the messages this account sent. `at` is when the socket saw it. */
export function normalizeUpdates(accountId: string, updates: readonly BaileysMessageUpdate[], at: Date): StatusEvent[] {
  const events: StatusEvent[] = [];
  for (const entry of updates) {
    if (!isObject(entry) || !isObject(entry.key) || !entry.key.fromMe || !isObject(entry.update)) continue;
    const id = text(entry.key.id);
    const status = receiptOf(entry.update.status);
    if (!id || !status) continue;
    events.push({
      type: "status",
      accountId,
      externalId: id,
      status,
      at,
      contactId: contactAddress(entry.key),
      error: status === "FAILED" ? "ERROR" : null,
      callbackData: null,
    });
  }
  return events;
}
