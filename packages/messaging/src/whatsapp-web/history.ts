import type { InboundContent } from "../core/types";
import type { BaileysHistorySet, BaileysMessage } from "./baileys-port";
import { addressJid, contactAddress, contentOf, longNumber } from "./normalize";

/**
 * On-demand history: the messages of ONE chat, read from the phone and handed
 * back to the caller, never to the inbox or the engine.
 *
 * `fetchMessageHistory` asks the phone for messages before an anchor and
 * returns only a request id; the answer arrives later on `messaging-history.set`
 * (which can even come BEFORE the call resolves). This module holds the
 * pending requests, matches an answer to the chat it is for, and reduces each
 * message to what a model may read: text, or a placeholder kind for media.
 * Nothing here keeps a message after its request settles.
 */

/** The message a history read starts before: the inbound message that began the turn. */
export interface HistoryAnchor {
  externalId: string;
  sentAt: Date;
  fromMe: boolean;
}

/**
 * One message of a chat's history. `kind` is `text`, `interactive`, `audio`, or the channel's own type for
 * anything else (`image`, `sticker`, `video`): text is carried only for `text` and `interactive`.
 */
export interface WhatsAppWebHistoryMessage {
  externalId: string;
  fromMe: boolean;
  sentAt: Date;
  text: string | null;
  kind: string;
}

/** `proto.HistorySync.HistorySyncType.ON_DEMAND`. */
const ON_DEMAND = 6;

const isOnDemand = (syncType: unknown): boolean => syncType === ON_DEMAND || syncType === "ON_DEMAND";

/** What a content keeps: its text (or none) and the placeholder `kind`. Media keeps neither bytes nor keys. */
function kept(content: InboundContent): { text: string | null; kind: string } {
  switch (content.kind) {
    case "TEXT":
      return { text: content.text, kind: "text" };
    case "INTERACTIVE":
      return { text: content.title || null, kind: "interactive" };
    case "AUDIO":
      return { text: null, kind: "audio" };
    default:
      return { text: null, kind: content.channelType.toLowerCase() };
  }
}

/** One raw message → its text-only form, or null for a protocol message, a malformed one or one with no id or time. */
export function historyMessage(message: BaileysMessage): WhatsAppWebHistoryMessage | null {
  const id = message?.key?.id;
  const seconds = longNumber(message?.messageTimestamp);
  const content = contentOf(message?.message);
  if (typeof id !== "string" || id === "" || seconds === null || !content) return null;
  return { externalId: id, fromMe: message.key.fromMe === true, sentAt: new Date(seconds * 1000), ...kept(content) };
}

/** Whether a message key belongs to the contact's chat, by either of the chat's addresses (a LID or its phone number). */
const inChat = (contactId: string, key: BaileysMessage["key"]): boolean =>
  contactAddress(key) === contactId || [key.remoteJid, key.remoteJidAlt].includes(addressJid(contactId));

/** The messages of one contact's chat out of a history batch: oldest first, each id once, the newest `count`. */
export function chatHistory(contactId: string, messages: readonly BaileysMessage[], count: number): WhatsAppWebHistoryMessage[] {
  const seen = new Set<string>();
  const found: WhatsAppWebHistoryMessage[] = [];
  for (const raw of messages) {
    if (!raw?.key || !inChat(contactId, raw.key)) continue;
    const message = historyMessage(raw);
    if (!message || seen.has(message.externalId)) continue;
    seen.add(message.externalId);
    found.push(message);
  }
  found.sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime());
  return count > 0 ? found.slice(-count) : [];
}

interface Pending {
  contactId: string;
  count: number;
  requestId: string | null;
  settle(messages: WhatsAppWebHistoryMessage[]): void;
}

/** A request waiting for its answer. */
export interface HistoryWait {
  /** The messages, or `[]` on a timeout, an abandoned request or a closed socket. Never rejects. */
  result: Promise<WhatsAppWebHistoryMessage[]>;
  /** The id `fetchMessageHistory` returned: from then on an answer naming another id is not this one's. */
  setRequestId(id: string): void;
  /** Settle with nothing: the call that was to fetch it failed. */
  abandon(): void;
}

export class HistoryRequests {
  private readonly pending = new Set<Pending>();

  /** Register a request BEFORE the call is made: the answer may beat the call's own return. `sleep` is the deadline. */
  wait(contactId: string, count: number, timeoutMs: number, sleep: (ms: number) => Promise<void>): HistoryWait {
    let entry!: Pending;
    const result = new Promise<WhatsAppWebHistoryMessage[]>((resolve) => {
      entry = {
        contactId,
        count,
        requestId: null,
        settle: (messages) => {
          this.pending.delete(entry);
          resolve(messages);
        },
      };
    });
    this.pending.add(entry);
    void sleep(timeoutMs).then(() => entry.settle([]));
    return { result, setRequestId: (id) => void (entry.requestId = id), abandon: () => entry.settle([]) };
  }

  /** A `messaging-history.set`: settles the first request whose chat it answers. Anything else, and any late answer, is dropped. */
  answer(set: BaileysHistorySet): void {
    if (!isOnDemand(set.syncType) || !Array.isArray(set.messages)) return;
    const named = typeof set.peerDataRequestSessionId === "string" ? set.peerDataRequestSessionId : null;
    for (const entry of [...this.pending]) {
      if (named && entry.requestId && named !== entry.requestId) continue;
      const messages = chatHistory(entry.contactId, set.messages, entry.count);
      if (messages.length === 0) continue;
      entry.settle(messages);
      return;
    }
  }

  /** The socket closed: nothing more will come. */
  flush(): void {
    for (const entry of [...this.pending]) entry.settle([]);
  }
}
