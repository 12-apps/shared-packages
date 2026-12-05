import { describe, expect, it } from "vitest";

import type { StaffReplyContact, StaffReplyNotice } from "../core/ports";
import type { SentElsewhereEvent } from "../core/types";
import { createMemoryMessagingStore } from "../core/memory-store";
import { encodeEnvelope, parseEnvelope } from "../whatsapp-web";
import { CONTACT, NOW, PHONE_NUMBER_ID } from "./fixtures";
import { TENANT, createHarness, silent } from "./harness";

/**
 * FUT-6128 — a message the owner sent from the store's phone to a contact who
 * has no conversation on that connection yet opens one, in `HUMAN`, only when
 * the host vouches for the contact (`hooks.opensOnStaffReply`). Without the
 * hook, or when it says no or throws, the message is dropped as before.
 */

const SENT_AT = new Date(NOW.getTime() + 5000);

const phoneReply = (externalId: string): SentElsewhereEvent => ({
  type: "sent_elsewhere",
  accountId: PHONE_NUMBER_ID,
  contactId: CONTACT,
  externalId,
  sentAt: SENT_AT,
  content: { kind: "TEXT", text: "Oi! Seu pedido saiu agora" },
});

function setup(opens: (contact: StaffReplyContact) => boolean | Promise<boolean>, memory = createMemoryMessagingStore()) {
  const notices: StaffReplyNotice[] = [];
  const asked: StaffReplyContact[] = [];
  const errors: string[] = [];
  const harness = createHarness({
    store: memory,
    adapter: (adapter) => ({ ...adapter, parse: parseEnvelope }),
    logger: { ...silent, error: (message: string) => void errors.push(message) },
    hooks: {
      onStaffReply: (notice) => void notices.push(notice),
      opensOnStaffReply: (contact) => {
        asked.push(contact);
        return opens(contact);
      },
    },
  });
  return { ...harness, dump: () => memory.dump(), notices, asked, errors };
}

describe("a phone message to a contact with no conversation yet", () => {
  it("opens the conversation in HUMAN, stores the message and announces it, when the host vouches for the contact", async () => {
    const h = setup(() => true);
    const connection = await h.connect();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-1")]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "staff-message" }] });

    const { conversations, messages } = h.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ contactId: CONTACT, state: "HUMAN", lastInboundAt: null, lastMessageAt: SENT_AT, contactName: null, hasText: true });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ direction: "OUTBOUND", authorKind: "STAFF", externalId: "PHONE-OPEN-1", deliveryStatus: "SENT" });
    expect(h.asked).toEqual([{ tenantId: TENANT, channel: "whatsapp", connectionId: connection.id, contactId: CONTACT }]);
    expect(h.notices).toHaveLength(1);
    expect(h.notices[0]!.conversation).toMatchObject({ id: conversations[0]!.id, state: "HUMAN" });
  });

  it("keeps the opened conversation in HUMAN when the contact answers", async () => {
    const h = setup(() => true);
    await h.connect();
    await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-2")]));
    const answer = { type: "message", accountId: PHONE_NUMBER_ID, contactId: CONTACT, contactName: "Ana", externalId: "IN-1", sentAt: new Date(NOW.getTime() + 9000), content: { kind: "TEXT", text: "Obrigada!" }, optOut: false } as const;
    await h.deliver(encodeEnvelope([answer]));
    const { conversations, messages } = h.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ state: "HUMAN" });
    expect(messages.map((message) => message.direction)).toEqual(["OUTBOUND", "INBOUND"]);
  });

  it("drops the message when the host says no", async () => {
    const h = setup(async () => false);
    await h.connect();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-3")]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "dropped", reason: "no-conversation" }] });
    expect(h.dump().conversations).toHaveLength(0);
    expect(h.dump().messages).toHaveLength(0);
    expect(h.notices).toHaveLength(0);
  });

  it("drops the message, and logs, when the host's hook throws", async () => {
    const h = setup(() => {
      throw new Error("lookup down");
    });
    await h.connect();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-4")]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "dropped", reason: "no-conversation" }] });
    expect(h.dump().conversations).toHaveLength(0);
    expect(h.errors.some((line) => line.includes("opensOnStaffReply failed: lookup down"))).toBe(true);
  });

  it("is never asked when the contact already has a conversation on this connection", async () => {
    const h = setup(() => true);
    await h.connect();
    const inbound = { type: "message", accountId: PHONE_NUMBER_ID, contactId: CONTACT, contactName: null, externalId: "IN-0", sentAt: NOW, content: { kind: "TEXT", text: "Oi" }, optOut: false } as const;
    await h.deliver(encodeEnvelope([inbound]));
    await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-5")]));
    expect(h.asked).toHaveLength(0);
    expect(h.dump().conversations[0]).toMatchObject({ state: "AGENT", lastMessageAt: SENT_AT });
  });

  it("lands in the contact's own conversation when the contact's first message wins the race to open it", async () => {
    const memory = createMemoryMessagingStore();
    const h = setup(async (contact) => {
      // The contact writes while the host is deciding: their message opens the conversation first.
      await memory.createConversation({ ...contact, contactName: null, state: "AGENT", lastInboundAt: NOW, lastMessageAt: NOW, hasText: true });
      return true;
    }, memory);
    await h.connect();
    const { outcomes } = await h.deliver(encodeEnvelope([phoneReply("PHONE-OPEN-6")]));
    expect(outcomes[0]).toMatchObject({ events: [{ kind: "staff-message" }] });
    const { conversations, messages } = h.dump();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ state: "AGENT", lastInboundAt: NOW, lastMessageAt: SENT_AT });
    expect(messages).toHaveLength(1);
    expect(h.notices[0]!.conversation.state).toBe("AGENT");
  });
});
