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
 * so it can pause its agent. It changes no conversation state itself.
 *
 * Into a conversation the contact ALREADY has on this connection: the store's
 * phone also carries the owner's family and friends, so a message to someone
 * the store never talked to here is dropped (`no-conversation`), never stored.
 * Unless the host vouches for the contact (`hooks.opensOnStaffReply`): then
 * the conversation is opened in `HUMAN`, a person already answering it.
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
  if (!conversation) return { kind: "dropped", reason: "no-conversation" };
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

/** The contact's conversation on this connection, brought up to this message's time; null when there is none. */
async function touchConversation(
  ctx: EngineContext,
  connection: StoredConnection,
  event: SentElsewhereEvent,
  carriesText: boolean,
): Promise<ConversationView | null> {
  const { store } = ctx.config;
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const existing = await store.findConversation(connection.tenantId, connection.channel, event.contactId);
    if (!existing) {
      if (!(await hostOpens(ctx, connection, event))) return null;
      const opened = await openForStaff(ctx, connection, event, carriesText);
      if (opened) return opened;
      continue;
    }
    if (existing.connectionId !== connection.id) return null;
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

/** Whether the host lets this message open a conversation; a throw is logged and read as no. */
async function hostOpens(ctx: EngineContext, connection: StoredConnection, event: SentElsewhereEvent): Promise<boolean> {
  const hook = ctx.config.hooks?.opensOnStaffReply;
  if (!hook) return false;
  try {
    return (await hook({ tenantId: connection.tenantId, channel: connection.channel, connectionId: connection.id, contactId: event.contactId })) === true;
  } catch (error) {
    ctx.config.logger.error(`messaging.inbound: opensOnStaffReply failed: ${errorText(error)}`, { error });
    return false;
  }
}

/**
 * Open the contact's conversation for the owner's message, in `HUMAN`: a person
 * is answering, so no agent may take the contact's reply. No inbound time (the
 * contact has not written). Null when another worker's insert won the race: the
 * caller re-reads and lands in the winner's row.
 */
async function openForStaff(ctx: EngineContext, connection: StoredConnection, event: SentElsewhereEvent, carriesText: boolean): Promise<ConversationView | null> {
  const created = await ctx.config.store.createConversation({
    tenantId: connection.tenantId,
    channel: connection.channel,
    contactId: event.contactId,
    contactName: null,
    connectionId: connection.id,
    state: "HUMAN",
    lastInboundAt: null,
    lastMessageAt: event.sentAt,
    hasText: carriesText,
  });
  const ours = created.state === "HUMAN" && created.lastInboundAt === null && created.lastMessageAt?.getTime() === event.sentAt.getTime();
  return ours ? created : null;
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
