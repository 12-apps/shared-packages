import type { InboundContent, NormalizedEvent, OutboundContent } from "../core/types";

/**
 * The choices a personal account offered, remembered so the contact's typed
 * answer reads as the tap it stands for.
 *
 * A personal account cannot send reply buttons or lists: `renderOutboundText`
 * sends them as numbered lines, and the contact answers with text. An agent
 * built for the Cloud adapter expects `INTERACTIVE { replyId, title }`. This
 * module keeps the last choices offered to each contact (in memory, bounded,
 * expiring) and turns an answer that is EXACTLY a listed number or EXACTLY a
 * choice's title into that `INTERACTIVE`. Anything else stays `TEXT`.
 *
 * An offer maps only the first reply after it: any later message to that
 * contact, from this session (plain text included) or from the owner's phone
 * (`sent_elsewhere`), clears it, because the "1" that follows answers that.
 */

/** One offered choice: the id the agent gave it and the title the contact sees. */
export interface OfferedChoice {
  replyId: string;
  title: string;
}

/** The choices an outbound message offers, in the order {@link renderOutboundText} numbers them. Empty for plain text and a URL button. */
export function choicesOf(content: OutboundContent): OfferedChoice[] {
  if (content.kind === "TEXT" || content.kind === "CTA_URL") return [];
  if (content.kind === "BUTTONS") return content.buttons.map((button) => ({ replyId: button.id, title: button.title }));
  return content.sections.flatMap((section) => section.rows.map((row) => ({ replyId: row.id, title: row.title })));
}

/** Case, accents and spacing out of the way: `" Sim, Por Favor "` and `"sim, por favor"` are one title. */
export function foldTitle(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** `"1"`, `"1."`, `" 2 "`, `"3)"` → the number; anything else (`"1 pizza"`, `"2x"`) → null. */
export function listedNumber(value: string): number | null {
  // Trimmed and bounded first, so the pattern has one whitespace run and stays linear on any input.
  const text = value.trim();
  if (text.length > 8) return null;
  const match = /^(\d{1,3})(?:\s*[.)])?$/.exec(text);
  return match ? Number(match[1]) : null;
}

interface Offer {
  choices: readonly OfferedChoice[];
  folded: readonly string[];
  at: number;
}

export interface ChoiceMemoryOptions {
  /** How many contacts are remembered; the least recently offered goes first. Default 500. */
  maxContacts?: number;
  /** How long an offer stays answerable. Default 2 hours. */
  ttlMs?: number;
  now?(): Date;
}

export class ChoiceMemory {
  private readonly offers = new Map<string, Offer>();
  private readonly maxContacts: number;
  private readonly ttlMs: number;
  private readonly now: () => Date;

  constructor(options: ChoiceMemoryOptions = {}) {
    this.maxContacts = options.maxContacts ?? 500;
    this.ttlMs = options.ttlMs ?? 2 * 60 * 60 * 1000;
    this.now = options.now ?? (() => new Date());
  }

  /** Remember what was just sent to a contact: its choices replace the earlier offer, and plain text clears it. */
  offer(contactId: string, content: OutboundContent): void {
    const choices = choicesOf(content);
    this.offers.delete(contactId);
    if (choices.length === 0) return;
    this.offers.set(contactId, { choices, folded: choices.map((choice) => foldTitle(choice.title)), at: this.now().getTime() });
    for (const oldest of this.offers.keys()) {
      if (this.offers.size <= this.maxContacts) break;
      this.offers.delete(oldest);
    }
  }

  /**
   * The choice a typed answer stands for, or null. A listed number wins over a
   * title. A match uses the offer up (the answer was given); a miss, an
   * expired offer or a contact never offered anything clears nothing.
   */
  resolve(contactId: string, answer: string): OfferedChoice | null {
    const offer = this.offers.get(contactId);
    if (!offer) return null;
    if (this.now().getTime() - offer.at > this.ttlMs) {
      this.offers.delete(contactId);
      return null;
    }
    const number = listedNumber(answer);
    const index = number === null ? offer.folded.indexOf(foldTitle(answer)) : number - 1;
    const choice = offer.choices[index];
    if (!choice || index < 0) return null;
    this.offers.delete(contactId);
    return choice;
  }

  /** Something else was said to the contact since: the offer no longer maps their reply. */
  forget(contactId: string): void {
    this.offers.delete(contactId);
  }

  get size(): number {
    return this.offers.size;
  }
}

/**
 * The events, in socket order, with each TEXT answer that picks an offered choice read as `INTERACTIVE`. A
 * `sent_elsewhere` clears its contact's offer. Every other event is returned as it came.
 */
export function applyChoices(memory: ChoiceMemory, events: readonly NormalizedEvent[]): NormalizedEvent[] {
  return events.map((event) => {
    if (event.type === "sent_elsewhere") memory.forget(event.contactId);
    if (event.type !== "message" || event.content.kind !== "TEXT") return event;
    const choice = memory.resolve(event.contactId, event.content.text);
    const content: InboundContent | null = choice ? { kind: "INTERACTIVE", replyId: choice.replyId, title: choice.title } : null;
    return content ? { ...event, content } : event;
  });
}
