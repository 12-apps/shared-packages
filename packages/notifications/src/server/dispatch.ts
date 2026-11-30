import type {
  DeliveryStatus,
  NotificationChannel,
  NotificationContent,
  NotificationLogger,
  TransportRecipient,
} from '../types';

import type {
  NotificationContactDirectory,
  NotificationDeliveryRow,
  NotificationsDb,
  NotificationsDbProvider,
} from './db';
import type { PushSubscriptionStore } from './push-subscriptions';
import type { TransportRegistry } from './transports/registry';
import { failed, markSent } from './dispatch-outcome';
import { guestRecipient } from './guest-recipient';
import type { ProviderRejection } from './twilio';
import type { NotificationRow } from '../wire';

/**
 * Handing a delivery to its transport, and the retry sweep that re-hands the
 * ones that did not make it (12-15).
 *
 * ## Every send is CLAIMED first
 *
 * A dispatcher never sends a row it merely READ. It moves the row `QUEUED →
 * SENDING` with one conditional `updateMany` whose `where` carries the
 * precondition, and sends only when that statement reports `count === 1`:
 *
 *     updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'SENDING' } })
 *
 * The database decides the winner, in one statement, so two dispatchers racing
 * the same delivery produce exactly one provider call. The version this replaced
 * read the QUEUED rows, called `transport.send`, and only then wrote `SENT` —
 * with nothing marking the row taken in between, which is a read-validate-write
 * with a network round trip in the window. It needed no crash to double-send: a
 * sweep whose backlog outlived its own cron interval overlapped itself, and
 * every row the first run had not yet reached was sent twice. On SMS and
 * WhatsApp that is a second billed message to a real phone.
 *
 * A single-threaded fake cannot tell the two implementations apart, which is why
 * the concurrency contracts are pinned against real SQL in
 * `harness/backend/tests/notifications-pipeline.test.ts` as well as against the
 * in-memory seam.
 *
 * ## Nothing is retried forever
 *
 * Each claim increments `attempts` — at CLAIM time, so a dispatcher that dies
 * mid-send still spends one — and the `maxAttempts`-th failure writes `DEAD`
 * instead of `FAILED`. A `DEAD` row is terminal: no sweep selects it again.
 * Without a ceiling a permanently invalid destination is a billed provider call
 * on every sweep for the life of the row, and the sweep's working set only ever
 * grows.
 *
 * ## The sweep is bounded and cannot un-send
 *
 * It selects on `updatedAt` (never `createdAt`), takes at most `take` rows, and
 * re-queues each one with the same conditional-update shape — status pinned to
 * what was read, plus the staleness predicate. A row another dispatcher has
 * already moved fails that predicate, so a committed `SENT` can never be dragged
 * back to `QUEUED`.
 */

/** Claims a delivery gets before it is DEAD. Overridable per mount. */
export const DEFAULT_MAX_DELIVERY_ATTEMPTS = 5;

/** Rows one sweep may take. Bounds a run to well inside a cron interval. */
export const DEFAULT_SWEEP_TAKE = 200;

/** Default staleness cutoff: a row that has not moved in five minutes. */
export const DEFAULT_SWEEP_CUTOFF_MS = 5 * 60_000;

/**
 * The statuses a sweep may return to QUEUED, once stale.
 *
 * `SENDING` is in the list because that is what a dispatcher that died mid-send
 * leaves behind, and it is safe precisely because of the cutoff: a SENDING row
 * younger than the cutoff belongs to a dispatcher that is still working.
 * `SENT` and `DEAD` are absent, and that is the whole point of them.
 */
const RETRYABLE: DeliveryStatus[] = ['FAILED', 'QUEUED', 'SENDING'];

/**
 * The consent gate: of `channels`, the ones this person's number may
 * be sent on. Applied before EVERY send, so a row queued (or failed) while the
 * number was confirmed is never sent after an opt-out or a phone change.
 */
export type NotificationConsentGate = (
  userId: string,
  phone: string | null,
  channels: NotificationChannel[],
  /** Channels the notification's type is exempt from needing a confirmation on. */
  exempt?: readonly NotificationChannel[],
) => Promise<NotificationChannel[]>;

/** A send the provider refused because of the NUMBER (see `./twilio.ts`). */
export interface NotificationRejectedSend {
  deliveryId: string;
  /** The account, or `null` for a GUEST send (`notifyGuest`). */
  userId: string | null;
  /** The phone on file when the send was refused. */
  phone: string | null;
  channel: NotificationChannel;
  kind: ProviderRejection;
}

/** What dispatch needs from the mount. */
export interface NotificationDispatchDeps {
  db: NotificationsDbProvider;
  transports: TransportRegistry;
  pushSubscriptions: PushSubscriptionStore;
  contacts: NotificationContactDirectory;
  logger: NotificationLogger;
  maxAttempts: number;
  consentGate?: NotificationConsentGate;
  /**
   * The channels a notification TYPE is exempt from needing a confirmation on
   * (`consentExempt` of its generator). Read again before every send, from the
   * stored row's type. Absent = no type is exempt; a type with no registered
   * generator falls back to `[]` (consent still required: it fails safe).
   */
  consentExemptOf?: (type: string) => readonly NotificationChannel[];
  /**
   * A GUEST's gate (`notifyGuest`): the paid channels this number may still get
   * with no account. Applied before every send of a guest row, as
   * {@link NotificationDispatchDeps.consentGate} is for an account's.
   */
  guestGate?: (
    phone: string,
    channels: NotificationChannel[],
    /** Channels the notification's type is exempt from needing a confirmation on. */
    exempt?: readonly NotificationChannel[],
  ) => Promise<NotificationChannel[]>;
  /**
   * Told once per send refused for the number itself, after its row is DEAD:
   * the consent engine drops a grandfathering (a bad number) or records the
   * opt-out (the person replied STOP to the provider). Never fails the send.
   */
  onRejected?: (rejection: NotificationRejectedSend) => Promise<void>;
}

/** Load the recipient's destinations once, for every transport's gate. */
export async function loadRecipient(
  deps: NotificationDispatchDeps,
  userId: string,
  clientId: string | null,
  side: string | null,
): Promise<TransportRecipient | null> {
  const contact = await deps.contacts.getContact(userId);
  if (!contact) return null;
  return {
    userId,
    email: contact.email,
    phone: contact.phone,
    // Carried through UNRESOLVED and only where the host supplied one: the
    // absent case has to stay distinguishable from a stated language, because
    // that is what lets a generator apply its own default in one place.
    ...(contact.locale === undefined ? {} : { locale: contact.locale }),
    clientId,
    side,
    // SCOPED, and this is what keeps `supports()` honest: it gates on this
    // number, so an unscoped count would enqueue a WEB_PUSH delivery for a
    // notification no reachable subscription exists for.
    pushSubscriptionCount: await deps.pushSubscriptions.count(userId, clientId, side),
  };
}

/** The stored row's recipient: a guest's phone, or the account's contact. */
async function recipientOf(
  deps: NotificationDispatchDeps,
  notification: Pick<NotificationRow, 'userId' | 'recipientPhone' | 'clientId' | 'side'>,
): Promise<TransportRecipient | null> {
  if (notification.userId !== null) {
    return loadRecipient(deps, notification.userId, notification.clientId, notification.side);
  }
  const phone = notification.recipientPhone ?? null;
  return phone === null ? null : guestRecipient(phone, notification.clientId, notification.side);
}

/** The stored inbox row, back as the agnostic content a formatter takes. */
function contentOf(notification: {
  title: string;
  body: string;
  link: string | null;
  data: unknown;
}): NotificationContent {
  return {
    title: notification.title,
    body: notification.body,
    ...(notification.link !== null ? { link: notification.link } : {}),
    data: (notification.data ?? {}) as Record<string, unknown>,
  };
}

/**
 * Claim one delivery and, if we won it, send it.
 *
 * Resolves whether a provider call was made, which is what the sweep counts —
 * "dispatched" must mean sends attempted, not rows looked at.
 */
async function sendClaimed(
  deps: NotificationDispatchDeps,
  client: NotificationsDb,
  delivery: NotificationDeliveryRow,
  content: NotificationContent,
  recipient: TransportRecipient,
): Promise<boolean> {
  const claimed = await client.notificationDelivery.updateMany({
    where: { id: delivery.id, status: 'QUEUED' },
    data: { status: 'SENDING', attempts: { increment: 1 } },
  });
  // Someone else moved it between our read and here. They own the send now.
  if (claimed.count !== 1) return false;

  const transport = deps.transports.get(delivery.channel as NotificationChannel);
  let providerMessageId: string | undefined;
  try {
    if (!transport) throw new Error(`No transport declared for ${delivery.channel}.`);
    const result = await transport.send(transport.format(content) as never, recipient);
    providerMessageId = result?.providerMessageId;
  } catch (error) {
    await failed(deps, client, delivery, recipient, error);
    return true;
  }
  await markSent(deps, client, delivery.id, providerMessageId);
  return true;
}

/**
 * The recipient no longer exists, so no channel will ever reach them.
 *
 * The rows are marked DEAD rather than left QUEUED: `getContact` returning null
 * is the host saying "no such person" (the same answer `notify` throws on), and
 * a QUEUED row for a deleted account is a row every sweep, forever, picks up and
 * cannot deliver.
 */
async function abandonUnreachable(
  deps: NotificationDispatchDeps,
  client: NotificationsDb,
  queued: readonly NotificationDeliveryRow[],
  userId: string | null,
): Promise<void> {
  deps.logger.error(
    `[notifications] no contact for ${userId === null ? 'a guest row with no phone' : `user ${userId}`}: ` +
      `${queued.length} delivery row(s) marked DEAD`,
  );
  for (const delivery of queued) {
    await client.notificationDelivery.update({
      where: { id: delivery.id },
      data: { status: 'DEAD', error: 'The contact directory no longer knows this recipient.' },
    });
  }
}

/**
 * The queued rows the consent gate still lets through; the others are written
 * DEAD, guarded on QUEUED like a claim. DEAD and not FAILED: consent withdrawn
 * is not a transient fault, and a sweep that re-queued the row would only meet
 * the same gate. One consent read, and none for a notification whose rows are
 * all on channels that need no consent.
 */
async function withConsent(
  deps: NotificationDispatchDeps,
  client: NotificationsDb,
  queued: NotificationDeliveryRow[],
  recipient: TransportRecipient,
  type: string,
): Promise<NotificationDeliveryRow[]> {
  const channels = queued.map((row) => row.channel as NotificationChannel);
  const gate = gateFor(deps, recipient, type);
  if (!gate) return queued;
  const kept = new Set(await gate(channels));
  const withdrawn = queued.filter((row) => !kept.has(row.channel as NotificationChannel));
  for (const row of withdrawn) {
    await client.notificationDelivery.updateMany({
      where: { id: row.id, status: 'QUEUED' },
      data: { status: 'DEAD', error: 'No consent for this number on this channel any more.' },
    });
  }
  return queued.filter((row) => kept.has(row.channel as NotificationChannel));
}

/**
 * The gate a recipient's rows pass before every send: the guest gate for a
 * guest (with none wired, NOTHING of a guest's is sent: a STOP it cannot check
 * is not honoured), the consent gate for an account (none = everything).
 */
function gateFor(
  deps: NotificationDispatchDeps,
  recipient: TransportRecipient,
  type: string,
): ((channels: NotificationChannel[]) => Promise<NotificationChannel[]>) | null {
  if (recipient.guest) {
    const guestGate = deps.guestGate;
    const phone = recipient.phone;
    const exempt = deps.consentExemptOf?.(type) ?? [];
    return (channels) => (guestGate && phone ? guestGate(phone, channels, exempt) : Promise.resolve([]));
  }
  const consentGate = deps.consentGate;
  if (!consentGate) return null;
  const exempt = deps.consentExemptOf?.(type) ?? [];
  return (channels) => consentGate(recipient.userId, recipient.phone, channels, exempt);
}

/**
 * Send every still-QUEUED delivery of one notification, claiming each one first.
 *
 * Safe to call repeatedly and safe to call concurrently: SENT, SENDING and DEAD
 * rows are not selected, and of two callers that both read the same QUEUED row
 * only one wins the claim.
 */
export async function dispatchOne(
  deps: NotificationDispatchDeps,
  notificationId: string,
): Promise<number> {
  const client = await deps.db();
  const notification = await client.notification.findUnique({ where: { id: notificationId } });
  if (!notification) return 0;
  const queued = await client.notificationDelivery.findMany({
    where: { notificationId, status: 'QUEUED' },
  });
  if (queued.length === 0) return 0;

  // The STORED column, so the retry sweep scopes identically to the first
  // attempt — anything less would let a retry leak what the first send withheld.
  const recipient = await recipientOf(deps, notification);
  if (!recipient) {
    await abandonUnreachable(deps, client, queued, notification.userId);
    return 0;
  }

  const content = contentOf(notification);
  const sendable = await withConsent(deps, client, queued, recipient, notification.type);
  // Sequential on purpose: one recipient's channels (2–4 sends) gain little
  // from parallelism, and providers rate-limit per sender anyway.
  let sent = 0;
  for (const delivery of sendable) {
    if (await sendClaimed(deps, client, delivery, content, recipient)) sent += 1;
  }
  return sent;
}

/**
 * Return one stale row to QUEUED, or report that somebody else got there first.
 *
 * The `where` is the guard, and every clause of it is load-bearing: `status`
 * pinned to the value we READ means a row that has since been SENT is not
 * dragged back (the unguarded version matched on `id` alone and reverted
 * committed sends, leaving a row claiming QUEUED with a `sent_at`), and
 * `updatedAt < cutoff` means a row a concurrent sweep already re-queued — whose
 * `updated_at` is now — is not re-queued a second time.
 */
async function requeue(
  client: NotificationsDb,
  row: NotificationDeliveryRow,
  cutoff: Date,
): Promise<boolean> {
  const moved = await client.notificationDelivery.updateMany({
    where: { id: row.id, status: row.status as DeliveryStatus, updatedAt: { lt: cutoff } },
    data: { status: 'QUEUED' },
  });
  return moved.count === 1;
}

/**
 * Retry sweep for a cron/admin trigger: re-dispatch deliveries that have not
 * moved in `olderThanMs`.
 *
 * BOUNDED by `take`, deliberately. Unbounded, a 2 000-row outage backlog is a
 * single run that takes minutes of sequential provider round trips — outliving
 * its own cron interval, so the next tick starts while it is still working. The
 * claim makes that overlap harmless; the bound makes it rare.
 */
export async function drainPending(
  deps: NotificationDispatchDeps,
  olderThanMs: number,
  take: number,
): Promise<{ dispatched: number }> {
  const client = await deps.db();
  const cutoff = new Date(Date.now() - olderThanMs);
  const stale = await client.notificationDelivery.findMany({
    where: { status: { in: RETRYABLE }, updatedAt: { lt: cutoff } },
    orderBy: { updatedAt: 'asc' },
    take,
  });

  const notificationIds = new Set<string>();
  for (const row of stale) {
    if (await requeue(client, row, cutoff)) notificationIds.add(row.notificationId);
  }

  let dispatched = 0;
  for (const id of notificationIds) {
    // Isolated per notification: an unreachable host seam on one of them must
    // not cost every later row in the batch its retry.
    try {
      dispatched += await dispatchOne(deps, id);
    } catch (error) {
      deps.logger.error(`[notifications] sweep failed to dispatch ${id}:`, error);
    }
  }
  return { dispatched };
}
