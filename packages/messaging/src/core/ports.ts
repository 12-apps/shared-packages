import type { ChannelAdapter } from "./channel";
import type { MessagingStore } from "./store";
import type { ConversationState, ConversationView, MessageView, NormalizedEvent } from "./types";

/**
 * What the engine needs FROM its host. The mechanism (the inbox, the tenant
 * resolution, the conversation states, the outbound bookkeeping, the
 * retention) is the engine's and appears nowhere here.
 */

/**
 * Sealing and opening a stored credential. The KEY is the host's: the package
 * never sees it. `open` THROWS on a ciphertext that will not open — a row
 * sealed under a rotated key must fail a send loudly, never read as "no
 * credential".
 */
export interface MessagingSecretsPort {
  seal(plaintext: string): string | Promise<string>;
  open(sealed: string): string | Promise<string>;
}

/**
 * Defer one job run by wire name — the shape of `@12-apps/wiring/ports`'
 * `JobsEnqueuePort`. Never throws. The engine enqueues only its own
 * namespaced job (`messaging.process-delivery`).
 */
export interface MessagingEnqueuePort {
  enqueue(
    name: string,
    payload: unknown,
    options?: { dedupeKey?: string },
  ): Promise<{ enqueued: boolean; reason?: string }>;
}

/** The clock, so a test or a replay decides what "now" is. */
export interface MessagingClockPort {
  now(): Date;
}

/** Where the engine says what it did — the wiring `LoggerPort` shape. Never handed a credential. */
export interface MessagingLogger {
  info(message: string, ...meta: unknown[]): void;
  warn(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
}

/** What `onInboundMessage` is told: the conversation as it now stands, and the stored message. */
export interface InboundMessageNotice {
  conversation: ConversationView;
  message: MessageView;
}

/** What `onStaffReply` is told: the conversation, and the stored message the owner sent from another device. */
export interface StaffReplyNotice {
  conversation: ConversationView;
  message: MessageView;
}

/** What `opensOnStaffReply` is asked: the tenant's connection and the contact the owner wrote to. */
export interface StaffReplyContact {
  tenantId: string;
  channel: string;
  connectionId: string;
  contactId: string;
}

/** What a re-opened conversation may become. */
export type ReopenState = Exclude<ConversationState, "OPTED_OUT">;

/** The host's answers to what only it knows about a conversation. All optional. */
export interface MessagingHooks {
  /**
   * A contact's message was stored. The host's agent (or a person's inbox)
   * picks it up here. Called once per stored message, never for a redelivery,
   * and NOT for a message that opted the contact out — nothing may be said to
   * them. Keep it short (enqueue the host's own job): a throw is logged, never
   * retried, because the message is already stored. Default: nothing.
   */
  onInboundMessage?(notice: InboundMessageNotice): Promise<void> | void;
  /**
   * The account's owner answered a contact from ANOTHER device (their phone),
   * on a channel that shows it (WhatsApp Web's `sent_elsewhere` event). The
   * message is stored first, as an outbound `STAFF` message, and this runs once
   * per stored message, never for a redelivery and never for the echo of a send
   * the engine made. The engine changes no state itself: a host that wants its
   * agent to step aside does it here (`setState(..., "HUMAN")`, a timer).
   * A throw is logged, never retried. Default: nothing.
   */
  onStaffReply?(notice: StaffReplyNotice): Promise<void> | void;
  /**
   * Whether a message the owner sent from another device may OPEN a
   * conversation with a contact who has none on this connection yet. The
   * store's phone also carries the owner's family and friends, so only the
   * host can tell a customer from them (a known customer's number, a
   * conversation on another of its channels). When it answers true, the
   * conversation is created in `HUMAN` (a person is answering), the message is
   * stored in it and `onStaffReply` runs as for any other. Default: never
   * (the message is dropped as `no-conversation`). A throw is logged and read
   * as false.
   */
  opensOnStaffReply?(contact: StaffReplyContact): boolean | Promise<boolean>;
  /**
   * The state a CLOSED or OPTED_OUT conversation re-opens into when its
   * contact writes again. Default: `AGENT`. A host never returns `OPTED_OUT`
   * (only the contact's own words put a conversation there): the type refuses
   * it, and an answer that slips through anyway is read as `AGENT`.
   */
  reopenState?(conversation: ConversationView): ReopenState | Promise<ReopenState>;
  /**
   * Events of a channel account NOBODY connected: a message, an opt-out or a
   * delivery receipt of a number the host itself owns on the same app (its
   * platform notification number, typically), which no tenant row resolves.
   *
   * Without this hook they are dropped, exactly as before. With it, the host is
   * handed them once per processed delivery: already signature-checked,
   * persisted and parsed, and still stored nowhere here (no conversation, no
   * message). An event of a CONNECTED, revoked or errored tenant account is
   * never handed over: a tenant's traffic is the tenant's, and the host's
   * platform path must not see it.
   *
   * A throw settles the delivery FAILED, so the reconciliation sweep runs it
   * again: the host's handler must be idempotent on the provider's message id.
   * Default: nothing.
   */
  onUnclaimedEvents?(channel: string, events: NormalizedEvent[]): Promise<void> | void;
}

/** Everything a host hands `createMessagingEngine`. */
export interface MessagingEngineConfig {
  store: MessagingStore;
  /** One per channel — `createWhatsAppAdapter(...)` and, later, its siblings. */
  adapters: readonly ChannelAdapter[];
  secrets: MessagingSecretsPort;
  enqueue: MessagingEnqueuePort;
  clock: MessagingClockPort;
  logger: MessagingLogger;
  hooks?: MessagingHooks;
  /**
   * How long a conversation's text is kept after its LAST message, in
   * milliseconds. Default 12 hours: the conversation lives in the contact's
   * own app, not with the tenant.
   */
  retentionMs?: number;
  /** How many conversations one retention pass purges. Default 500. */
  retentionBatchSize?: number;
  /** How many stored deliveries one reconciliation pass re-runs. Default 50. */
  reconcileBatchSize?: number;
  /** How many times a stored delivery may be processed before it is left for a person. Default 5. */
  maxDeliveryAttempts?: number;
  /**
   * How old an unprocessed delivery must be before the reconciliation sweep
   * re-runs it, so the sweep never races the job the webhook just queued.
   * Default 2 minutes.
   */
  reconcileAfterMs?: number;
}

/** The defaults the config's optional numbers take. */
export const MESSAGING_DEFAULTS = {
  retentionMs: 12 * 60 * 60 * 1000,
  retentionBatchSize: 500,
  reconcileBatchSize: 50,
  maxDeliveryAttempts: 5,
  reconcileAfterMs: 2 * 60 * 1000,
} as const;
