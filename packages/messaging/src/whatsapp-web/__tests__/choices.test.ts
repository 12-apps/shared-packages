import { describe, expect, it } from "vitest";

import type { InboundMessageEvent, NormalizedEvent, OutboundContent } from "../../core/types";
import { ChoiceMemory, applyChoices, choicesOf, foldTitle, listedNumber } from "../choices";

const CONTACT = "5511987654321";
const YES_NO: OutboundContent = { kind: "BUTTONS", text: "Confirma?", buttons: [{ id: "yes", title: "Sim" }, { id: "no", title: "Não" }] };
const MENU: OutboundContent = {
  kind: "LIST",
  text: "Escolha",
  buttonLabel: "Ver",
  sections: [{ title: "Pizzas", rows: [{ id: "mus", title: "Mussarela" }] }, { rows: [{ id: "cal", title: "Calabresa", description: "grande" }] }],
};

const text = (contactId: string, body: string): InboundMessageEvent => ({
  type: "message",
  accountId: "a",
  contactId,
  contactName: null,
  externalId: `id-${body}`,
  sentAt: new Date(0),
  content: { kind: "TEXT", text: body },
  optOut: false,
});

class TestClock {
  private at = 0;
  now = (): Date => new Date(this.at);
  setTo(ms: number): void {
    this.at = ms;
  }
  advance(ms: number): void {
    this.at += ms;
  }
}

describe("which choices an outbound message offers", () => {
  it("numbers buttons, and list rows across sections, as the rendered text does", () => {
    expect(choicesOf(YES_NO)).toEqual([{ replyId: "yes", title: "Sim" }, { replyId: "no", title: "Não" }]);
    expect(choicesOf(MENU)).toEqual([{ replyId: "mus", title: "Mussarela" }, { replyId: "cal", title: "Calabresa" }]);
    expect(choicesOf({ kind: "TEXT", text: "Oi" })).toEqual([]);
  });

  it("offers nothing for a URL button, and its send clears an earlier offer", () => {
    const cta: OutboundContent = { kind: "CTA_URL", text: "Pague aqui", buttonLabel: "Pagar online", url: "https://loja.example.test/pagar" };
    expect(choicesOf(cta)).toEqual([]);
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    memory.offer(CONTACT, cta);
    expect(memory.resolve(CONTACT, "1")).toBeNull();
  });
});

describe("reading an answer", () => {
  it("reads a listed number, with or without a dot, a bracket or spaces", () => {
    for (const answer of ["1", "1.", " 1 ", "1)", "\n1\n"]) {
      const memory = new ChoiceMemory();
      memory.offer(CONTACT, YES_NO);
      expect(memory.resolve(CONTACT, answer)).toEqual({ replyId: "yes", title: "Sim" });
    }
  });

  it("reads a title whatever its case, accents and spacing", () => {
    for (const answer of ["não", "NAO", "  Não  ", "nao"]) {
      const memory = new ChoiceMemory();
      memory.offer(CONTACT, YES_NO);
      expect(memory.resolve(CONTACT, answer)).toEqual({ replyId: "no", title: "Não" });
    }
    expect(foldTitle("  Pão   de  Queijo ")).toBe("pao de queijo");
  });

  it("reads nothing else, and a miss clears nothing", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    for (const answer of ["3", "0", "1 pizza", "sim por favor", "2x", "", "11", "1.5"]) expect(memory.resolve(CONTACT, answer)).toBeNull();
    expect(memory.resolve(CONTACT, "2")).toEqual({ replyId: "no", title: "Não" });
  });

  it("uses an offer up when it matches, and not before", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    expect(memory.resolve(CONTACT, "1")).not.toBeNull();
    expect(memory.resolve(CONTACT, "1")).toBeNull();
  });

  it("answers only for the contact that was offered, and the latest offer replaces the earlier one", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    expect(memory.resolve("5511911111111", "1")).toBeNull();
    memory.offer(CONTACT, MENU);
    expect(memory.resolve(CONTACT, "sim")).toBeNull();
    expect(memory.resolve(CONTACT, "2")).toEqual({ replyId: "cal", title: "Calabresa" });
  });

  it("a plain text sent after the offer clears it: an offer maps only the first reply after it", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    memory.offer("5511911111111", YES_NO);
    memory.offer(CONTACT, { kind: "TEXT", text: "Qual o seu endereço?" });
    expect(memory.resolve(CONTACT, "2")).toBeNull();
    expect(memory.resolve("5511911111111", "2")).toEqual({ replyId: "no", title: "Não" });
  });
});

describe("how long and how many are remembered", () => {
  it("lets an offer expire after the ttl, 2 hours by default", () => {
    const clock = new TestClock();
    const memory = new ChoiceMemory({ now: clock.now });
    memory.offer(CONTACT, YES_NO);
    clock.setTo(2 * 60 * 60 * 1000);
    expect(memory.resolve(CONTACT, "1")).not.toBeNull();
    memory.offer(CONTACT, YES_NO);
    clock.advance(2 * 60 * 60 * 1000 + 1);
    expect(memory.resolve(CONTACT, "1")).toBeNull();
    expect(memory.size).toBe(0);
  });

  it("keeps the most recently offered contacts only", () => {
    const memory = new ChoiceMemory({ maxContacts: 2 });
    memory.offer("a", YES_NO);
    memory.offer("b", YES_NO);
    memory.offer("a", YES_NO);
    memory.offer("c", YES_NO);
    expect(memory.size).toBe(2);
    expect(memory.resolve("b", "1")).toBeNull();
    expect(memory.resolve("a", "1")).not.toBeNull();
    expect(memory.resolve("c", "1")).not.toBeNull();
  });
});

describe("applying it to inbound events", () => {
  it("turns a matching TEXT into INTERACTIVE and leaves every other event as it came", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    const status: NormalizedEvent = { type: "status", accountId: "a", externalId: "x", status: "READ", at: new Date(0), contactId: CONTACT, error: null, callbackData: null };
    const audio: NormalizedEvent = { ...text(CONTACT, "x"), content: { kind: "AUDIO", mediaId: "m", mimeType: null } };
    const other = text("5511900000000", "1");
    const [stay, answered, ...rest] = applyChoices(memory, [text(CONTACT, "talvez"), text(CONTACT, " 2 "), status, audio, other]);
    expect(stay).toMatchObject({ content: { kind: "TEXT", text: "talvez" } });
    expect(answered).toMatchObject({ content: { kind: "INTERACTIVE", replyId: "no", title: "Não" }, externalId: "id- 2 " });
    expect(rest).toEqual([status, audio, other]);
  });
});

describe("listing numbers", () => {
  it("accepts only a bare number", () => {
    expect(listedNumber(" 12. ")).toBe(12);
    expect(listedNumber("1 2")).toBeNull();
    expect(listedNumber("-1")).toBeNull();
  });
});

describe("a message the account sent from another device", () => {
  it("clears that contact's offer, so the contact's next number is text", () => {
    const memory = new ChoiceMemory();
    memory.offer(CONTACT, YES_NO);
    memory.offer("5511911111111", YES_NO);
    const phone: NormalizedEvent = {
      type: "sent_elsewhere",
      accountId: "a",
      contactId: CONTACT,
      externalId: "PHONE-1",
      sentAt: new Date(0),
      content: { kind: "TEXT", text: "Já te respondo" },
    };
    const [passed, reply, other] = applyChoices(memory, [phone, text(CONTACT, "1"), text("5511911111111", "1")]);
    expect(passed).toBe(phone);
    expect(reply).toMatchObject({ content: { kind: "TEXT", text: "1" } });
    expect(other).toMatchObject({ content: { kind: "INTERACTIVE", replyId: "yes" } });
  });
});

describe("listedNumber on hostile input", () => {
  it("refuses a long run of spaces and still reads spaced numbers", () => {
    expect(listedNumber(`1${" ".repeat(50_000)}x`)).toBeNull();
    expect(listedNumber(" 2 ")).toBe(2);
    expect(listedNumber("3 )")).toBe(3);
    expect(listedNumber("1.")).toBe(1);
  });
});
