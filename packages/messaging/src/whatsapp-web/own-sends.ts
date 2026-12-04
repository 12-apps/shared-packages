import type { SentElsewhereEvent } from "../core/types";
import { systemTimers, type WhatsAppWebTimers } from "./timers";

/**
 * Tells a message the account sent from ANOTHER device from the echo of a
 * send this session made.
 *
 * A linked device sees every message of the account on `messages.upsert`,
 * its own sends included, and the echo can arrive BEFORE `sendMessage`
 * resolves with the id. So: the ids of finished sends are remembered (bounded),
 * and a `fromMe` event that arrives while sends are in flight is HELD, stamped
 * with THOSE sends, and judged against the ids once they settle (a send that
 * starts later never holds it). The engine already recorded its own sends; an
 * echo reaching the host as "the owner replied from the phone" would pause the
 * agent on its own reply.
 *
 * Bounded: an event is held at most `maxHoldMs` (a send that never settles
 * cannot pin it), at most `maxHeld` events are held (the oldest is judged and
 * released first), and `reset` (the socket closed) releases everything. A
 * released event is judged against the ids known then. Released events reach
 * the host later than events that arrived after them.
 */

export interface OwnSendsOptions {
  timers?: WhatsAppWebTimers;
  /** The longest an event waits for its sends. Default 30 s. */
  maxHoldMs?: number;
  /** How many events may be held at once. Default 200. */
  maxHeld?: number;
  /** How many sent ids are remembered. Default 1000. */
  remembered?: number;
}

interface Held {
  event: SentElsewhereEvent;
  /** The sends in flight when it arrived that have not settled yet. */
  waitingOn: Set<number>;
  timer: unknown;
}

export class OwnSends {
  private readonly ids = new Set<string>();
  private readonly inFlight = new Set<number>();
  private sequence = 0;
  private held: Held[] = [];
  private readonly timers: WhatsAppWebTimers;
  private readonly maxHoldMs: number;
  private readonly maxHeld: number;
  private readonly remembered: number;

  /** `release` gets the held events that turned out to be from another device, when they are judged. */
  constructor(
    private readonly release: (events: SentElsewhereEvent[]) => void,
    options: OwnSendsOptions = {},
  ) {
    this.timers = options.timers ?? systemTimers;
    this.maxHoldMs = options.maxHoldMs ?? 30_000;
    this.maxHeld = options.maxHeld ?? 200;
    this.remembered = options.remembered ?? 1000;
  }

  /** Run one send. Its id is remembered whether the caller or the echo gets there first. */
  async track<T extends { externalId: string }>(run: () => Promise<T>): Promise<T> {
    this.sequence += 1;
    const send = this.sequence;
    this.inFlight.add(send);
    let id: string | null = null;
    try {
      const result = await run();
      id = result.externalId;
      return result;
    } finally {
      this.inFlight.delete(send);
      if (id) this.remember(id);
      for (const entry of this.held) entry.waitingOn.delete(send);
      this.releaseWhere((entry) => entry.waitingOn.size === 0);
    }
  }

  /** The events to hand on NOW: not our own, and none while a send is in flight (those are held). */
  accept(events: readonly SentElsewhereEvent[]): SentElsewhereEvent[] {
    if (this.inFlight.size === 0) return this.judge(events);
    for (const event of events) this.hold(event);
    const excess = new Set(this.held.slice(0, Math.max(0, this.held.length - this.maxHeld)));
    this.releaseWhere((entry) => excess.has(entry));
    return [];
  }

  /** The socket closed: release everything held, and hold nothing for the sends that were in flight. */
  reset(): void {
    this.inFlight.clear();
    this.releaseWhere(() => true);
  }

  private hold(event: SentElsewhereEvent): void {
    const entry: Held = { event, waitingOn: new Set(this.inFlight), timer: null };
    entry.timer = this.timers.setTimeout(() => this.releaseWhere((held) => held === entry), this.maxHoldMs);
    this.held.push(entry);
  }

  /** Release the held entries `done` picks, in the order they arrived, judged against the ids known now. */
  private releaseWhere(done: (entry: Held) => boolean): void {
    const out: Held[] = [];
    const kept: Held[] = [];
    for (const entry of this.held) (done(entry) ? out : kept).push(entry);
    if (out.length === 0) return;
    this.held = kept;
    for (const entry of out) this.timers.clearTimeout(entry.timer);
    const events = this.judge(out.map((entry) => entry.event));
    if (events.length > 0) this.release(events);
  }

  private judge(events: readonly SentElsewhereEvent[]): SentElsewhereEvent[] {
    return events.filter((event) => !this.ids.has(event.externalId));
  }

  private remember(id: string): void {
    this.ids.add(id);
    for (const oldest of this.ids) {
      if (this.ids.size <= this.remembered) break;
      this.ids.delete(oldest);
    }
  }
}
