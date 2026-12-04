import { describe, expect, it } from "vitest";

import { parseWhatsAppPayload } from "../../whatsapp/parse";
import { textMessage } from "../../__tests__/fixtures";
import type { BaileysMessage } from "../baileys-port";
import { ENVELOPE_FORMAT, encodeEnvelope, parseEnvelope } from "../envelope";
import { addressJid, contactAddress, contentOf, longNumber, normalizeSentElsewhere, normalizeUpdates, normalizeUpsert, receiptOf } from "../normalize";

/**
 * Recorded shapes: each message below is what Baileys 7 emits on
 * `messages.upsert` for that case, trimmed to the fields the layer reads
 * (the protobuf's other fields are ignored by design).
 */
const ACCOUNT = "5511900000000";
const CONTACT = "5511987654321";
const AT = new Date("2026-11-14T12:00:00.000Z");
const SECONDS = AT.getTime() / 1000;

function message(overrides: Partial<BaileysMessage> & { message?: object | null } = {}): BaileysMessage {
  return {
    key: { remoteJid: `${CONTACT}@s.whatsapp.net`, fromMe: false, id: "3EB0C716E96119CA9A9A" },
    message: { conversation: "oi" },
    messageTimestamp: SECONDS,
    pushName: "Ana Souza",
    ...overrides,
  };
}

const live = (...messages: BaileysMessage[]) => normalizeUpsert(ACCOUNT, { type: "notify", messages });

describe("a live Baileys message", () => {
  it("normalizes to the SAME event the Cloud webhook's parser produces for that message", () => {
    const cloud = parseWhatsAppPayload(JSON.parse(textMessage("oi", { id: "3EB0C716E96119CA9A9A", phoneNumberId: ACCOUNT })) as unknown);
    expect(live(message())).toEqual(cloud);
  });

  it("reads an extended text, and one inside an ephemeral or view-once wrapper", () => {
    const extended = message({ message: { extendedTextMessage: { text: "com link https://x.test" }, messageContextInfo: {} } });
    const ephemeral = message({ message: { ephemeralMessage: { message: { extendedTextMessage: { text: "some" } } } } });
    expect(live(extended)[0]).toMatchObject({ content: { kind: "TEXT", text: "com link https://x.test" } });
    expect(live(ephemeral)[0]).toMatchObject({ content: { kind: "TEXT", text: "some" } });
  });

  it("reads a button and a list answer as INTERACTIVE", () => {
    expect(contentOf({ buttonsResponseMessage: { selectedButtonId: "yes", selectedDisplayText: "Sim" } })).toEqual({ kind: "INTERACTIVE", replyId: "yes", title: "Sim" });
    expect(contentOf({ listResponseMessage: { title: "Pizza", singleSelectReply: { selectedRowId: "row-1" } } })).toEqual({ kind: "INTERACTIVE", replyId: "row-1", title: "Pizza" });
  });

  it("keeps a voice note as AUDIO whose media id is the message id, never its keys", () => {
    const voice = message({ message: { audioMessage: { mimetype: "audio/ogg; codecs=opus", ptt: true, mediaKey: "c2VjcmV0", url: "https://mmg.test/x" } } });
    const [event] = live(voice);
    expect(event).toMatchObject({ content: { kind: "AUDIO", mediaId: "3EB0C716E96119CA9A9A", mimeType: "audio/ogg; codecs=opus" } });
    expect(encodeEnvelope([event!])).not.toContain("c2VjcmV0");
  });

  it("keeps any other content as OTHER with its type, as the Cloud parser does", () => {
    expect(live(message({ message: { imageMessage: { caption: "foto" } } }))[0]).toMatchObject({ content: { kind: "OTHER", channelType: "image" } });
  });

  it("flags a whole-message opt-out keyword, and stores it", () => {
    expect(live(message({ message: { conversation: "Parar!" } }))[0]).toMatchObject({ optOut: true });
    expect(live(message({ message: { conversation: "parar de enviar" } }))[0]).toMatchObject({ optOut: false });
  });

  it("reads a protobuf Long timestamp", () => {
    expect(longNumber({ low: SECONDS, high: 0, unsigned: true })).toBe(SECONDS);
    expect(live(message({ messageTimestamp: { low: SECONDS, high: 0 } }))[0]).toMatchObject({ sentAt: AT });
  });

  it("skips groups, broadcasts, channels, its own messages, protocol messages and history sync", () => {
    const skipped = [
      message({ key: { remoteJid: "120363000000000000@g.us", id: "G1", participant: `${CONTACT}@s.whatsapp.net` } }),
      message({ key: { remoteJid: "status@broadcast", id: "S1" } }),
      message({ key: { remoteJid: "120363000000000000@newsletter", id: "N1" } }),
      message({ key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "M1", fromMe: true } }),
      message({ message: { protocolMessage: { type: 0 } } }),
      message({ message: { reactionMessage: { text: "👍" } } }),
      message({ message: null }),
      message({ messageTimestamp: null }),
    ];
    expect(live(...skipped)).toEqual([]);
    expect(normalizeUpsert(ACCOUNT, { type: "append", messages: [message()] })).toEqual([]);
  });
});

describe("a contact's address", () => {
  it("is the phone number's digits, whichever side of a LID pair carries it", () => {
    expect(contactAddress({ remoteJid: `${CONTACT}:3@s.whatsapp.net` })).toBe(CONTACT);
    expect(contactAddress({ remoteJid: "987654321@lid", remoteJidAlt: `${CONTACT}@s.whatsapp.net` })).toBe(CONTACT);
  });

  it("is the whole LID when WhatsApp gives no number, and routes back as is", () => {
    expect(contactAddress({ remoteJid: "987654321@lid" })).toBe("987654321@lid");
    expect(addressJid("987654321@lid")).toBe("987654321@lid");
    expect(addressJid("+55 11 98765-4321")).toBe(`${CONTACT}@s.whatsapp.net`);
  });
});

describe("a receipt", () => {
  it("maps Baileys' message status to the engine's receipts; PENDING is none", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(receiptOf)).toEqual(["FAILED", null, "SENT", "DELIVERED", "READ", "READ", null]);
  });

  it("is read only for a message this account sent", () => {
    const updates = [
      { key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "OUT1", fromMe: true }, update: { status: 3 } },
      { key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "IN1", fromMe: false }, update: { status: 4 } },
      { key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "OUT2", fromMe: true }, update: { starred: true } },
    ];
    expect(normalizeUpdates(ACCOUNT, updates, AT)).toEqual([
      { type: "status", accountId: ACCOUNT, externalId: "OUT1", status: "DELIVERED", at: AT, contactId: CONTACT, error: null, callbackData: null },
    ]);
  });
});

describe("the envelope", () => {
  it("round-trips every event type, dates included", () => {
    const events = [
      ...live(message(), message({ key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "A1" }, message: { audioMessage: { mimetype: "audio/ogg" } } })),
      ...normalizeUpdates(ACCOUNT, [{ key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id: "OUT1", fromMe: true }, update: { status: 0 } }], AT),
      { type: "opt_out" as const, accountId: ACCOUNT, contactId: CONTACT, at: AT },
    ];
    expect(parseEnvelope(encodeEnvelope(events))).toEqual(events);
  });

  it("yields nothing for another format or an unknown event, and throws only on bytes that are not JSON", () => {
    expect(parseEnvelope(JSON.stringify({ object: "whatsapp_business_account", entry: [] }))).toEqual([]);
    expect(parseEnvelope(JSON.stringify({ format: ENVELOPE_FORMAT, events: [{ type: "message", accountId: ACCOUNT }, { type: "weird" }] }))).toEqual([]);
    expect(() => parseEnvelope("not json")).toThrow();
  });
});

describe("messages the account sent itself", () => {
  const mine = (id: string, body: object | null, key: Partial<BaileysMessage["key"]> = {}) =>
    message({ key: { remoteJid: `${CONTACT}@s.whatsapp.net`, id, fromMe: true, ...key }, message: body });
  const sent = (...messages: BaileysMessage[]) => normalizeSentElsewhere(ACCOUNT, { type: "notify", messages });

  it("reads a fromMe text as a sent_elsewhere event, and normalizeUpsert still never reads it as inbound", () => {
    const own = mine("M1", { extendedTextMessage: { text: "já vou" } });
    expect(live(own)).toEqual([]);
    expect(sent(own)).toEqual([{ type: "sent_elsewhere", accountId: ACCOUNT, contactId: CONTACT, externalId: "M1", sentAt: AT, content: { kind: "TEXT", text: "já vou" } }]);
  });

  it("carries media as OTHER, never its keys, and skips what is not one person's message", () => {
    expect(sent(mine("A", { audioMessage: { mimetype: "audio/ogg", mediaKey: "SECRET" } }))).toMatchObject([{ content: { kind: "OTHER", channelType: "audio" } }]);
    expect(sent(mine("I", { imageMessage: { mediaKey: "SECRET" } }))).toMatchObject([{ content: { kind: "OTHER", channelType: "image" } }]);
    expect(JSON.stringify(sent(mine("I", { imageMessage: { mediaKey: "SECRET" } })))).not.toContain("SECRET");
    expect(sent(mine("G", { conversation: "x" }, { remoteJid: "1203@g.us" }))).toEqual([]);
    expect(sent(mine("P", { protocolMessage: { type: 0 } }))).toEqual([]);
    expect(sent(message())).toEqual([]);
    expect(normalizeSentElsewhere(ACCOUNT, { type: "append", messages: [mine("H", { conversation: "x" })] })).toEqual([]);
  });
});
