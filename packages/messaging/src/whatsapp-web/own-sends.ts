import type { SentElsewhereEvent } from "../core/types";

/**
 * Tells a message the account sent from ANOTHER device from the echo of a
 * send this session made.
 *
 * A linked device sees every message of the account on `messages.upsert`,
 * its own sends included, and the echo can arrive BEFORE `sendMessage`
 * resolves with the id. So: the ids of finished sends are remembered (bounded),
 * and while any send is still in flight the `fromMe` events that arrive are
 * HELD, then judged against the ids once the sends settle. The engine already
 * recorded its own sends; an echo reaching the host as "the owner replied from
 * the phone" would pause the agent on its own reply.
 */
export class OwnSends {
  private readonly ids = new Set<string>();
  private inFlight = 0;
  private held: SentElsewhereEvent[] = [];

  /** `release` gets the held events that turned out to be from another device, once no send is in flight. */
  constructor(
    private readonly release: (events: SentElsewhereEvent[]) => void,
    private readonly remembered = 1000,
  ) {}

  /** Run one send. Its id is remembered whether the caller or the echo gets there first. */
  async track<T extends { externalId: string }>(run: () => Promise<T>): Promise<T> {
    this.inFlight += 1;
    let id: string | null = null;
    try {
      const result = await run();
      id = result.externalId;
      return result;
    } finally {
      this.inFlight -= 1;
      if (id) this.remember(id);
      if (this.inFlight === 0 && this.held.length > 0) this.release(this.take());
    }
  }

  /** The events to hand on NOW: not our own, and not while a send is still in flight (those wait). */
  accept(events: readonly SentElsewhereEvent[]): SentElsewhereEvent[] {
    if (this.inFlight > 0) {
      this.held.push(...events);
      return [];
    }
    return events.filter((event) => !this.ids.has(event.externalId));
  }

  private take(): SentElsewhereEvent[] {
    const held = this.held;
    this.held = [];
    return held.filter((event) => !this.ids.has(event.externalId));
  }

  private remember(id: string): void {
    this.ids.add(id);
    for (const oldest of this.ids) {
      if (this.ids.size <= this.remembered) break;
      this.ids.delete(oldest);
    }
  }
}
