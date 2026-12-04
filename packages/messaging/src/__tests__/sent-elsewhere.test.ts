import { describe, expect, it } from "vitest";

import type { StaffReplyNotice } from "../core/ports";
import type { InboundContent, SentElsewhereEvent } from "../core/types";
import { encodeEnvelope, parseEnvelope } from "../whatsapp-web";
import { CONTACT, NOW, PHONE_NUMBER_ID } from "./fixtures";
import { TENANT, createHarness } from "./harness";

/**
 * FUT-6128 — a message the account's owner sent from another device is stored
 * as the store's own (an OUTBOUND `STAFF` message) and announced to the host,
 * but only in a conversation the contact already has on that connection: the
 * store's phone also carries family and friends, and those are never stored.
 * The Cloud adapter's parser is swapped for the WhatsApp Web envelope's, so the
 * event travels the real inbox.
 */

const sentAt = (offsetSeconds: number) => new Date(NOW.getTime() + offsetSeconds * 1000);

const phoneReply = (externalId: string, offsetSeconds: number, content: InboundContent = { kind: "TEXT", text: "Já separei o seu pedido" }): SentElsewhereEvent => ({
  type: "sent_elsewhere",
  accountId: PHONE_NUMBER_ID,
  contactId: CONTACT,
  externalId,
  sentAt: sentAt(offsetSeconds),
  content,
});

function setup() {
  const notices: StaffReplyNotice[] = [];
  const harness = createHarness({
    adapter: (adapter) => ({ ...adapter, parse: parseEnvelope }),
    hooks: { onStaffReply: (notice) => void notices.push(notice) },
  });
  return { ...harness, notices };
}

describe("a message sent from another device", () => {
  it("is stored once as the store's own message, SENT, and announced to the host", async () => {
    const h = setup();
    await h.connect();
    await openConversation(h);
    const first = await h.deliver(encodeEnvelope([phoneReply("PHONE-1", 5)]));
    expect(first.outcomes[0]).toMatchObject({ kind: "processed", events: [{ kind: "staff-message" }] });

    // A different body (the inbox dedupes identical ones itself) naming the same id twice.
    const again = await h.deliver(encodeEnvelope([phoneReply("PHONE-1", 5), phoneReply("PHONE-1", 5)]));
    expect(again.outcomes[0]).toMatchObject({ kind: "processed", events: [{ kind: "duplicate" }, { kind: "duplicate" }] });

    const { conversations, messages } = h.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ contactId: CONTACT, state: "AGENT", lastInboundAt: NOW, lastMessageAt: sentAt(5), hasText: true });
    expect(messages).toHaveLength(2);
    expect(messages[1]).toMatchObject({
      direction: "OUTBOUND",
      kind: "TEXT",
      body: "Já separei o seu pedido",
      externalId: "PHONE-1",
      deliveryStatus: "SENT",
      authorKind: "STAFF",
      staffUserId: null,
      createdAt: sentAt(5),
    });
    expect(h.notices).toHaveLength(1);
    expect(h.notices[0]!.message.externalId).toBe("PHONE-1");
    expect(h.notices[0]!.conversation.id).toBe(conversations[0]!.id);
  });

  it("lands in the conversation the contact opened, moving only its last message time and leaving its state", async () => {
    const h = setup();
    await h.connect();
    await h.engine.setState(TENANT, (await openConversation(h)).id, "HUMAN");
    await h.deliver(encodeEnvelope([phoneReply("PHONE-2", 10)]));
    const { conversations, messages } = h.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ state: "HUMAN", lastInboundAt: NOW, lastMessageAt: sentAt(10) });
    expect(messages.map((message) => message.direction)).toEqual(["INBOUND", "OUTBOUND"]);
  });

  it("is never stored, and never opens a conversation, for a contact the store has no conversation with", async () => {
    const h = setup();
    await h.connect();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-6", 1, { kind: "TEXT", text: "Oi mãe, chego às 8" })]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "dropped", reason: "no-conversation" }] });
    expect(h.dump().conversations).toHaveLength(0);
    expect(h.dump().messages).toHaveLength(0);
    expect(h.notices).toHaveLength(0);
  });

  it("is never stored when the contact's conversation belongs to another of the tenant's connections", async () => {
    const h = setup();
    await h.connect();
    await openConversation(h);
    await h.connect(TENANT, "OTHER-NUMBER");
    const { outcomes } = await h.deliver(encodeEnvelope([{ ...phoneReply("PHONE-7", 1), accountId: "OTHER-NUMBER" }]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "dropped", reason: "no-conversation" }] });
    expect(h.dump().messages).toHaveLength(1);
    expect(h.notices).toHaveLength(0);
  });

  it("keeps media as a bodiless OTHER message, never text", async () => {
    const h = setup();
    await h.connect();
    await openConversation(h);
    await h.deliver(encodeEnvelope([phoneReply("PHONE-3", 1, { kind: "OTHER", channelType: "image" })]));
    const { messages } = h.dump();
    expect(messages[1]).toMatchObject({ kind: "OTHER", body: null, authorKind: "STAFF" });
  });

  it("is never announced when it is the engine's own send already recorded under that id", async () => {
    const h = setup();
    await h.connect();
    const conversation = await openConversation(h);
    const own = await h.engine.send({ tenantId: TENANT, conversationId: conversation.id, content: { kind: "TEXT", text: "Oi" }, author: { kind: "AGENT" } });
    expect(own.externalId).not.toBeNull();
    // The adapter here is the Cloud one: its own send recorded an id; the same id arriving as an event is a duplicate.
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply(own.externalId!, 20)]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "duplicate" }] });
    expect(h.notices).toHaveLength(0);
  });

  it("is dropped for an account nobody connected, and the host's own hook is not called", async () => {
    const h = setup();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-4", 1)]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "dropped", reason: "unknown-account" }] });
    expect(h.notices).toHaveLength(0);
  });

  it("round-trips the envelope, and skips a malformed event", () => {
    const event = phoneReply("PHONE-5", 3);
    expect(parseEnvelope(encodeEnvelope([event]))).toEqual([event]);
    const broken = JSON.stringify({ format: "whatsapp-web/1", events: [{ type: "sent_elsewhere", accountId: "a", contactId: "c", externalId: "e", sentAt: "nope", content: { kind: "TEXT", text: "x" } }] });
    expect(parseEnvelope(broken)).toEqual([]);
  });
});

/** The contact writes first: the conversation exists, in AGENT. */
async function openConversation(h: ReturnType<typeof setup>) {
  const inbound = { type: "message", accountId: PHONE_NUMBER_ID, contactId: CONTACT, contactName: null, externalId: "IN-0", sentAt: NOW, content: { kind: "TEXT", text: "Oi" }, optOut: false } as const;
  await h.deliver(encodeEnvelope([inbound]));
  return h.dump().conversations[0]!;
}
