import type { InboundContent, NormalizedEvent, ReceiptStatus } from "../core/types";

/**
 * The raw body a session hands the engine's inbox.
 *
 * The inbox stores every delivery raw before processing it, and re-parses it
 * on a retry. A socket has no HTTP body, so the session writes one: its
 * already-normalized events, as JSON. Never Baileys' own message objects —
 * they carry media keys and the full protobuf, and the inbox keeps what it
 * is given.
 *
 * `{ "format": "whatsapp-web/1", "events": [...] }`, dates as ISO strings.
 */
export const ENVELOPE_FORMAT = "whatsapp-web/1";

export function encodeEnvelope(events: readonly NormalizedEvent[]): string {
  return JSON.stringify({ format: ENVELOPE_FORMAT, events });
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const strOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
const date = (value: unknown): Date | null => {
  const parsed = typeof value === "string" ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? parsed : null;
};

const RECEIPTS: readonly ReceiptStatus[] = ["SENT", "DELIVERED", "READ", "FAILED"];

const CONTENT: Readonly<Record<string, (value: Json) => InboundContent | null>> = {
  TEXT: (value) => (typeof value.text === "string" ? { kind: "TEXT", text: value.text } : null),
  INTERACTIVE: (value) => (str(value.replyId) ? { kind: "INTERACTIVE", replyId: value.replyId as string, title: strOrNull(value.title) ?? "" } : null),
  AUDIO: (value) => (str(value.mediaId) ? { kind: "AUDIO", mediaId: value.mediaId as string, mimeType: strOrNull(value.mimeType) } : null),
  OTHER: (value) => (str(value.channelType) ? { kind: "OTHER", channelType: value.channelType as string } : null),
};

function content(value: unknown): InboundContent | null {
  if (!isObject(value) || typeof value.kind !== "string") return null;
  return CONTENT[value.kind]?.(value) ?? null;
}

function messageEvent(value: Json, accountId: string): NormalizedEvent | null {
  const contactId = str(value.contactId);
  const externalId = str(value.externalId);
  const sentAt = date(value.sentAt);
  const body = content(value.content);
  if (!contactId || !externalId || !sentAt || !body) return null;
  return { type: "message", accountId, contactId, contactName: strOrNull(value.contactName), externalId, sentAt, content: body, optOut: value.optOut === true };
}

function statusEvent(value: Json, accountId: string): NormalizedEvent | null {
  const externalId = str(value.externalId);
  const at = date(value.at);
  const status = RECEIPTS.find((receipt) => receipt === value.status);
  if (!externalId || !at || !status) return null;
  const optional = { contactId: strOrNull(value.contactId), error: strOrNull(value.error), callbackData: strOrNull(value.callbackData) };
  return { type: "status", accountId, externalId, status, at, ...optional };
}

function optOutEvent(value: Json, accountId: string): NormalizedEvent | null {
  const contactId = str(value.contactId);
  const at = date(value.at);
  return contactId && at ? { type: "opt_out", accountId, contactId, at } : null;
}

function sentElsewhereEvent(value: Json, accountId: string): NormalizedEvent | null {
  const contactId = str(value.contactId);
  const externalId = str(value.externalId);
  const sentAt = date(value.sentAt);
  const body = content(value.content);
  if (!contactId || !externalId || !sentAt || !body) return null;
  return { type: "sent_elsewhere", accountId, contactId, externalId, sentAt, content: body };
}

const EVENTS: Readonly<Record<string, (value: Json, accountId: string) => NormalizedEvent | null>> = {
  message: messageEvent,
  status: statusEvent,
  opt_out: optOutEvent,
  sent_elsewhere: sentElsewhereEvent,
};

function event(value: unknown): NormalizedEvent | null {
  if (!isObject(value) || typeof value.type !== "string") return null;
  const accountId = str(value.accountId);
  return accountId ? (EVENTS[value.type]?.(value, accountId) ?? null) : null;
}

/**
 * An envelope's events, in order. Another format, or an event of an unknown
 * shape, yields nothing for it; only bytes that are not JSON throw.
 */
export function parseEnvelope(rawBody: string): NormalizedEvent[] {
  const payload = JSON.parse(rawBody) as unknown;
  if (!isObject(payload) || payload.format !== ENVELOPE_FORMAT || !Array.isArray(payload.events)) return [];
  return payload.events.map(event).filter((parsed): parsed is NormalizedEvent => parsed !== null);
}
