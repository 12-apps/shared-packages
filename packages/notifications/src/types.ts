/**
 * Core types of the channel-agnostic notification system (12-15).
 *
 * Three decoupled layers, each open for extension without touching the others:
 *   - GENERATORS map a typed domain event to agnostic content (title/body/…).
 *   - The CHANNEL ROUTER always writes the notification-centre inbox record,
 *     then fans out one delivery per enabled channel.
 *   - TRANSPORTS format the agnostic content for one channel and send it.
 *
 * Nothing here knows about a concrete channel's wire format — that lives
 * entirely inside each transport adapter — and nothing here knows about a
 * concrete DOMAIN either: the event `type` set, the preference categories and
 * the channel list are all host config (see {@link NotificationTaxonomy}).
 */

/** Transport channels a notification can fan out to (DB CHECK mirrors this). */
export const NOTIFICATION_CHANNELS = ['EMAIL', 'SMS', 'WHATSAPP', 'WEB_PUSH'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/**
 * The preference categories are the HOST's, and required.
 *
 * There used to be a `NOTIFICATION_CATEGORIES = ['orders','payments','stock',
 * 'system']` here — one product's set — and `taxonomyOf` fell back to it
 * whenever a host passed none. The docstring argued the case itself: "it is
 * product vocabulary, not machinery", and then shipped the vocabulary anyway as
 * the default, which is the only part a forgetful host would ever see.
 *
 * The consequence was quiet rather than loud: the settings screen renders four
 * rows a foreign host never chose, its own categories are absent, and every
 * preference a user sets is filed against a taxonomy nothing else in that
 * system uses. Nothing throws, because `category` is deliberately a free string
 * — the packaged migration puts **no CHECK** on it, precisely because a closed
 * set would be wrong for every host but the first. That freedom is what made
 * the default undetectable.
 *
 * `channel` and `status` are different and keep their CHECKs: those ARE this
 * library's own closed sets.
 */
export type NotificationCategory = string;

/**
 * Per-channel delivery lifecycle (DB CHECK mirrors this).
 *
 * `SENDING` is the CLAIM: exactly one dispatcher moves a row out of `QUEUED`,
 * so two dispatchers can never both send the same delivery. A row left
 * `SENDING` is a dispatcher that died mid-send, and the sweep reclaims it once
 * it is older than the cutoff.
 *
 * `DEAD` is terminal: the attempt ceiling was reached (or the recipient no
 * longer exists, or its consent was withdrawn), and no sweep will pick the row
 * up again. Without it a permanently invalid destination is a billed provider
 * call on every sweep, forever, and the sweep's working set only grows.
 *
 * `DELIVERED` and `UNDELIVERED` are the PROVIDER's answer, applied by a
 * delivery receipt to a `SENT` row (`applyDeliveryReceipt`): forward only, the
 * first terminal answer wins, and neither is ever re-sent by the sweep.
 */
export type DeliveryStatus =
  | 'QUEUED'
  | 'SENDING'
  | 'SENT'
  | 'FAILED'
  | 'DEAD'
  | 'DELIVERED'
  | 'UNDELIVERED';

/**
 * Channel-agnostic content a generator produces. This is what the inbox stores
 * verbatim and what every transport's formatter receives — no channel may leak
 * its wire format into it.
 */
export interface NotificationContent {
  title: string;
  body: string;
  /** In-app deep link (a same-origin path such as `/orders/123`). */
  link?: string;
  /**
   * Structured extras for consumers that want more than text.
   *
   * TWO KEYS ARE RESERVED. `attention` (`ATTENTION_DATA_KEY` in
   * `./attention`), set to `calm`, `late` or `spent`, makes this an attention
   * push: the WEB_PUSH transport sends it only to the devices whose own level
   * wants that severity. And `liveSubject` (`LIVE_SUBJECT_KEY` in `./live`) ties
   * this notification to a live activity, and the WEB_PUSH transport turns it
   * into the tray `tag` that collapses every push about one subject onto a
   * single entry. A host already using that name for something else acquires
   * that behaviour without asking for it — so it is named here, on the field a
   * generator actually writes, and not only where the feature is documented.
   */
  data?: Record<string, unknown>;
}

/** Who receives a notification. `clientId` scopes it to a tenant when set. */
export interface NotificationRecipient {
  userId: string;
  clientId?: string;
}

/**
 * A GUEST: a person with a phone and NO account, told on a paid phone channel
 * about something a store holds for them (a place in a queue taken at the door).
 *
 * Always a store's (`clientId` is required): the store's plan gate and monthly
 * cap apply, and a guest is never a platform audience.
 */
export interface NotificationGuestRecipient {
  /** As typed or stored; normalized to E.164 with the consent config's country code. */
  phone: string;
  clientId: string;
  /** The guest's language, when the host knows it; absent = the generator's default. */
  locale?: string | null;
}

/** A typed domain event for a guest — see {@link NotificationGuestRecipient}. */
export interface NotificationGuestEvent<TPayload = unknown> {
  type: string;
  recipient: NotificationGuestRecipient;
  payload: TPayload;
}

/**
 * A typed domain event handed to `notify`. `type` selects the registered
 * generator; `payload` is that generator's typed input. Callers never touch
 * channels, formatting, or preferences.
 */
export interface NotificationEvent<TPayload = unknown> {
  type: string;
  recipient: NotificationRecipient;
  payload: TPayload;
}

/**
 * Maps one domain event type to agnostic content. Registered through the
 * server config (or `registerGenerator` for a late arrival); adding a
 * generator never touches existing generators, the router, or any transport
 * (open/closed).
 */
/**
 * Who the content is being rendered FOR — the reader, at the moment the
 * generator is asked.
 *
 * A notification is stored as rendered TEXT: title and body are columns, so
 * the language is chosen once, when the row is written, and never again. That
 * makes this the only honest place to ask. A generator is registered at BOOT —
 * a host that resolved its words there would pin every future reader to
 * whichever language the process happened to start in, invisibly, because a
 * single-locale host cannot tell the difference.
 *
 * The tag is the RECIPIENT's, never the request's. The person who triggers a
 * notification is routinely not the person who reads it: an invite is sent
 * because an administrator acted and is read by the invitee. Reading
 * `Accept-Language` here would be a bug that only ever surfaces as somebody
 * being told things in a language they do not speak.
 *
 * Absent means "nobody said" — a host with one audience, or one that stores no
 * per-user language, populates nothing and every generator answers with its
 * own default exactly as it did before this existed.
 */
export interface NotificationGenerateContext {
  readonly locale?: string | null;
}

export interface NotificationGenerator<TPayload = unknown> {
  /** The event key, dot-namespaced ("order.paid"). One generator per type. */
  type: string;
  /** The preference category the router gates this type's fan-out on. */
  category: NotificationCategory;
  /**
   * The channels this type may EVER use — AVAILABILITY, not preference.
   *
   * Absent (the default) means every channel, which is what every generator
   * written before this field keeps doing. A declared list is a hard cap the
   * router applies AFTER preferences: a user whose stored row explicitly
   * enables a channel this type does not offer still does not get it, because
   * the channel was never on offer for this message. That is the difference
   * from {@link channelDefaults} — a default is a starting point a user can
   * move, availability is the set of starting points that exist.
   *
   * It is per TYPE because the category is too coarse to say it: the three
   * comanda kitchen messages sit in `orders` next to `order.paid`, and a diner
   * three metres from the food wants a push, not correspondence, while the
   * buyer of a delivery order still wants the e-mail. Declaring `["WEB_PUSH"]`
   * on the mesa messages says that without splitting the category or taking
   * `order.paid`'s e-mail away with it.
   *
   * Unknown entries are ignored and order is irrelevant — the list is coerced
   * onto {@link NOTIFICATION_CHANNELS}. An EMPTY list is legal and means no
   * transport channel at all; the inbox record is written regardless, because
   * the inbox is not a channel a user opts out of.
   */
  channels?: readonly NotificationChannel[];
  /**
   * This type's starting toggles, overriding the category's defaults for the
   * channels it names and only where the user has made NO explicit choice.
   *
   * Stored preferences still win over it — that is what makes it a default.
   * To take a channel away from a user who asked for it, declare
   * {@link channels} instead.
   */
  channelDefaults?: Partial<Record<NotificationChannel, boolean>>;
  /**
   * Paid channels on which THIS type needs no confirmed number, although the
   * mount's `requireConsent` lists them. Honoured twice: when the delivery rows
   * are created and again just before every send (retries included), so a type
   * that is not exempt keeps being re-checked and an exempt one keeps going to
   * an unconfirmed number.
   *
   * It lifts the CONFIRMATION requirement only. A STOP (an opt-out of the
   * number on that channel) is always honoured, exempt or not. Absent or empty
   * (the default) exempts nothing.
   */
  consentExempt?: readonly NotificationChannel[];
  /**
   * Render this event's content for ONE recipient.
   *
   * `context` is OPTIONAL, and that is what keeps every generator written
   * before it working: a one-parameter `generate` is assignable to this
   * signature unchanged. A host that passes nothing is stating a fact — it has
   * no language for this reader — rather than asserting a default.
   */
  generate: (payload: TPayload, context?: NotificationGenerateContext) => NotificationContent;
}

/**
 * The recipient as a transport sees them: resolved destinations only. Built by
 * the router from the host's contact directory + the push subscriptions this
 * package owns; transports use it to answer
 * {@link NotificationTransport.supports}.
 */
export interface TransportRecipient {
  /** The account, or the empty string for a GUEST (see {@link TransportRecipient.guest}). */
  userId: string;
  /**
   * `true` for a guest (`notifyGuest`): no account, so no e-mail, no push and no
   * preferences — only {@link TransportRecipient.phone}. Absent on every account.
   */
  guest?: true;
  email: string | null;
  /**
   * The recipient's own language, when the host's contact directory states
   * one. Absent means "nobody said" — see {@link NotificationGenerateContext}.
   */
  locale?: string | null;
  /** Phone as the host stores it (transports normalize per provider rules). */
  phone: string | null;
  /**
   * How many push subscriptions this NOTIFICATION can actually reach — not how
   * many the user holds. Scoped by {@link TransportRecipient.clientId}.
   */
  pushSubscriptionCount: number;
  /**
   * The store this notification belongs to, or `null` for a platform-wide one
   *.
   *
   * REQUIRED, and deliberately so where optional is the tempting answer. An
   * optional field fails OPEN: a construction site that forgets it yields
   * `undefined`, which the push scope reads as "platform notification -> every
   * subscription" — precisely the cross-store fan-out this exists to stop.
   * Three construction sites is the argument FOR requiring it, not against; the
   * compiler then names them.
   *
   * Not a breaking change for adopters: every external use CONSUMES a recipient
   * through `supports`/`send` below, and the only constructors are in-package.
   */
  clientId: string | null;
  /**
   * The SIDE this notification is for (`customer`, `staff` — host vocabulary),
   * or `null` when the host did not classify its type.
   *
   * Required for the reason {@link TransportRecipient.clientId} is: optional
   * would fail OPEN, and a forgotten construction site would fan a staff alert
   * out to every customer app the person has installed.
   */
  side: string | null;
}

/**
 * One pluggable channel adapter: a FORMATTER (agnostic content → channel
 * message) plus a SENDER. Adding a channel = registering one of these; the
 * router dispatches through the registry and needs no change.
 *
 * `send` resolves on success and THROWS on failure — the router records the
 * error on the delivery row and isolates it from other channels. Sends must be
 * retry-safe: the router may re-dispatch a QUEUED/FAILED delivery.
 */
export interface NotificationTransport<TMessage = unknown> {
  channel: NotificationChannel;
  /**
   * Whether this recipient is addressable on this channel right now — the
   * destination exists (e-mail / phone / push subscription) AND the provider
   * is configured. `false` simply skips the channel (no delivery row).
   */
  supports(recipient: TransportRecipient): boolean;
  /** Transform the agnostic content into this channel's message shape. */
  format(content: NotificationContent): TMessage;
  /**
   * Deliver the formatted message to the recipient. Throws on failure.
   *
   * May resolve the provider's own id for the message, which the dispatcher
   * keeps on the delivery row so a later receipt can find it. `void` stays
   * legal: a transport that answers nothing simply gets no receipts.
   */
  send(message: TMessage, recipient: TransportRecipient): Promise<TransportSendResult | void>;
}

/** What a transport's `send` may answer: the provider's id for the message. */
export interface TransportSendResult {
  providerMessageId?: string;
}

/**
 * The host's product vocabulary. Everything below the surface (routing,
 * delivery rows, retries, the wire) is identical for every host; WHICH
 * categories exist and how they are labelled is not.
 */
export interface NotificationTaxonomy {
  /** The preference categories, in the order the settings screen lists them. */
  categories: readonly NotificationCategory[];
}

/**
 * The taxonomy in force. `categories` is REQUIRED — see above.
 *
 * The empty check was already here and stays: an empty list and a missing one
 * are the same mistake, and both now fail at assembly rather than rendering an
 * empty settings screen or somebody else's four rows.
 */
export function taxonomyOf(config: {
  categories: readonly NotificationCategory[];
}): NotificationTaxonomy {
  const categories = config.categories;
  if (!categories || categories.length === 0) {
    throw new Error(
      '@12-apps/notifications: `categories` is required and must not be empty — ' +
        'the preference categories are the host\'s product vocabulary.',
    );
  }
  return { categories: [...categories] };
}

/** The host's logger. Defaults to the console (the @12-apps/jobs precedent). */
export interface NotificationLogger {
  info(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
}
