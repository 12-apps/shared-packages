import type { EngineContext } from "./context";
import { errorText } from "./errors";
import type { EventOutcome } from "./inbound";
import type { StoredConnection } from "./store";
import type { ConversationView, MessageView, SentElsewhereEvent } from "./types";

/**
 * A message the account's owner sent from another device (their phone), applied.
 *
 * It is stored as an OUTBOUND message of the contact's conversation authored
 * by `STAFF` (no `staffUserId`: the channel does not say who held the phone),
 * `SENT` at the time the channel gave it, the same row shape `sendMessage`
 * writes. Then `hooks.onStaffReply` tells the host, once per stored message,
 * so it can pause its agent. It changes no conversation state itself, and it
 * opens the conversation when the owner wrote first (no inbound time then).
 *
 * Idempotent on the channel's message id: a redelivery, or an id the engine
 * already recorded for its own send, is a `duplicate`.
 */

const later = (a: Date | null, b: Date): Date => (a && a > b ? a : b);

/** How many times a conversation write is re-decided after losing a compare-and-set. */
const MAX_WRITE_ATTEMPTS = 6;

export async function handleSentElsewhere(ctx: EngineContext, connection: StoredConnection, event: SentElsewhereEvent): Promise<EventOutcome> {
  const { store } = ctx.config;
  if (await store.findMessageByExternalId(connection.channel, event.externalId)) return { kind: "duplicate" };
  const body = event.content.kind === "TEXT" ? event.content.text : null;
  const conversation = await touchConversation(ctx, connection, event, body !== null);
  const inserted = await store.insertMessage({
    conversationId: conversation.id,
    tenantId: connection.tenantId,
    channel: connection.channel,
    direction: "OUTBOUND",
    kind: body === null ? "OTHER" : "TEXT",
    body,
    options: null,
    attachmentRef: null,
    externalId: event.externalId,
    deliveryStatus: "SENT",
    authorKind: "STAFF",
    staffUserId: null,
    createdAt: event.sentAt,
  });
  if (!inserted.created) return { kind: "duplicate" };
  await notifyStaffReply(ctx, conversation, inserted.message);
  return { kind: "staff-message", conversationId: conversation.id, messageId: inserted.message.id };
}

/** The contact's conversation, opened or brought up to this message's time. */
async function touchConversation(
  ctx: EngineContext,
  connection: StoredConnection,
  event: SentElsewhereEvent,
  carriesText: boolean,
): Promise<ConversationView> {
  const { store } = ctx.config;
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const existing = await store.findConversation(connection.tenantId, connection.channel, event.contactId);
    if (!existing) {
      const created = await store.createConversation({
        tenantId: connection.tenantId,
        channel: connection.channel,
        contactId: event.contactId,
        contactName: null,
        connectionId: connection.id,
        state: "AGENT",
        lastInboundAt: null,
        lastMessageAt: event.sentAt,
        optedOutAt: null,
        hasText: carriesText,
      });
      // A lost insert race answers the winner's row: go again and update it.
      if (created.lastMessageAt?.getTime() === event.sentAt.getTime() && created.lastInboundAt === null) return created;
      continue;
    }
    const updated = await store.updateConversation(
      connection.tenantId,
      existing.id,
      { lastMessageAt: later(existing.lastMessageAt, event.sentAt), ...(carriesText ? { hasText: true } : {}) },
      { state: existing.state, lastInboundAt: existing.lastInboundAt, lastMessageAt: existing.lastMessageAt, optedOutAt: existing.optedOutAt },
    );
    if (updated) return updated;
  }
  throw new Error(`conversation ${event.contactId} kept changing under this message; retry`);
}

async function notifyStaffReply(ctx: EngineContext, conversation: ConversationView, message: MessageView): Promise<void> {
  const hook = ctx.config.hooks?.onStaffReply;
  if (!hook) return;
  try {
    await hook({ conversation, message });
  } catch (error) {
    // Stored; a retry would be a no-op. The host's failure is the host's to log and recover from.
    ctx.config.logger.error(`messaging.inbound: onStaffReply failed for ${conversation.id}: ${errorText(error)}`, { error });
  }
}
