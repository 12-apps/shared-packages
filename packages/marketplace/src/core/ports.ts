import type { AdapterRegistry } from "./registry";
import type { AdapterTokenCache, MarketplaceAdapter, MarketplaceHttp, StatusStep } from "./adapter";
import type { CatalogueImage, CatalogueItem, CatalogueItemsOptions } from "./catalogue-port";
import type { MarketplaceCourierAnswer, MarketplaceCourierFacts, PickupCodeValidation } from "./courier-port";
import type { MarketplaceDisputeChange, MarketplaceDisputeDelegate } from "./dispute-port";
import type { MarketplaceLifecycleAnswer, MarketplaceLifecycleFacts } from "./lifecycle-port";
import type { MarketplaceAppCredentialsPort, MarketplaceLinkAttemptDelegate } from "./linking-port";
import type { MarketplaceOpeningHoursPort } from "./opening-hours-port";
import type { LinkTargetOrderPort } from "./link-target-port";
import type { LogisticsOrderPort, LogisticsPorts } from "./logistics";
import type { ShippingPorts } from "./shipping";
import type {
  CancellationFailureDetail, CancellationFailureReason,
  MarketplaceAdmission, MarketplaceAdmissionResult,
  MarketplaceOrderSummary, MarketplaceRefusal, ResolvedOrderLine,
} from "./order-types";
import type { NormalizedCourierEvent, NormalizedEvent, NormalizedMarketplaceOrder } from "./types";

export type { MarketplaceLifecycleAnswer, MarketplaceLifecycleFacts } from "./lifecycle-port";
export type {
  CancellationFailureReason,
  MarketplaceAdmission,
  MarketplaceAdmissionResult,
  MarketplaceOrderSummary,
  MarketplaceRefusal,
  ResolvedOrderLine,
} from "./order-types";

/**
 * What the engine needs FROM its host, and nothing more.
 *
 * Everything below is something only the host can answer — where the rows
 * live, what an order IS in the product being sold, which key seals a secret,
 * how a job is queued, what time it is, who to tell. The MECHANISM (the
 * inbox and its dedup, the SKU map, the acceptance clock and its sweep, the
 * outbound bookkeeping) is the engine's and appears nowhere here.
 *
 * ## Never a default
 *
 * Every field is REQUIRED. A default would let a second host silently inherit
 * the first one's answers — an SLA, a batch size, a retry bound — and the
 * whole point of the ports is that those answers are the host's to give.
 */

/**
 * The Prisma delegates the engine reads and writes.
 *
 * Structural rather than a `PrismaClient` import: the engine must not depend
 * on the host's generated client, and this shape is what any client generated
 * from the shipped partial satisfies.
 *
 * Note what is NOT here: the host's order table. The engine cannot reach it,
 * which is why the acceptance clock lives in a table of the engine's own.
 */
export interface MarketplaceDb {
  marketplaceIntegration: {
    findMany(args: unknown): Promise<unknown[]>;
    findUnique(args: unknown): Promise<unknown>;
    upsert(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
    deleteMany(args: unknown): Promise<{ count: number }>;
  };
  marketplaceMenuLink: {
    findMany(args: unknown): Promise<unknown[]>;
    upsert(args: unknown): Promise<unknown>;
  };
  marketplaceInboxEvent: {
    findUnique(args: unknown): Promise<unknown>;
    findMany(args: unknown): Promise<unknown[]>;
    create(args: unknown): Promise<unknown>;
    update(args: unknown): Promise<unknown>;
    /** The acknowledgment's stamp (FUT-5984). */
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  marketplaceAcceptance: {
    findFirst(args: unknown): Promise<unknown>;
    findMany(args: unknown): Promise<unknown[]>;
    create(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  /**
   * OPTIONAL in the type, so a host on 1.x that has not yet composed the
   * catalogue model still compiles; the catalogue calls refuse without it
   * (FUT-4768, migration `20261113120000_marketplace_catalogue`).
   */
  marketplaceCataloguePublication?: {
    findFirst(args: unknown): Promise<unknown>;
    findMany(args: unknown): Promise<unknown[]>;
    upsert(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  /** OPTIONAL, as above: the marketplace's category ids, found or created once per name. */
  marketplaceCatalogueCategory?: {
    findFirst(args: unknown): Promise<unknown>;
    create(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  /**
   * OPTIONAL in the type, so a host on 1.x that has not yet composed the
   * pause model still compiles; `pauseStore` refuses without it (FUT-4851,
   * migration `20261113230000_marketplace_store_pause`).
   */
  marketplaceStorePause?: {
    findFirst(args: unknown): Promise<unknown>;
    findMany(args: unknown): Promise<unknown[]>;
    upsert(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  /**
   * OPTIONAL in the type, so a host on 1.x that has not yet composed the
   * status model still compiles; the lifecycle and status paths do nothing
   * without it (FUT-4653, migration `20261126120000_marketplace_status_updates`).
   */
  marketplaceStatusUpdate?: {
    findMany(args: unknown): Promise<unknown[]>;
    create(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
    /** OPTIONAL (FUT-6166): a Logistics run lets go of its claims when the order has no courier now. */
    deleteMany?(args: unknown): Promise<{ count: number }>;
  };
  /** OPTIONAL (FUT-7394): the store's week on each marketplace, migration `20261218180000_marketplace_opening_hours`. */
  marketplaceOpeningHours?: {
    findFirst(args: unknown): Promise<unknown>;
    findMany(args: unknown): Promise<unknown[]>;
    upsert(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  marketplaceLinkAttempt?: MarketplaceLinkAttemptDelegate; // OPTIONAL, as above; absent: no linking (FUT-5613).
  /** OPTIONAL (FUT-6099): the buyer's disputes, migration `20261203190000_marketplace_disputes`. */
  marketplaceDispute?: MarketplaceDisputeDelegate;
}

/** One decision as the host's admission sees it, BEFORE the claim commits. */
export interface MarketplaceAdmissionRequest {
  clientId: string;
  orderId: string;
  decision: "ACCEPT" | "REJECT";
  admission: MarketplaceAdmission;
  /**
   * The transaction the claim will commit in — the SAME object the host's
   * `transaction` port handed the engine, so a host that draws stock here
   * draws it atomically with the claim, and a refusal anywhere in the call
   * rolls the draw back.
   */
  db: MarketplaceDb;
}

/**
 * The host's domain, as five questions the engine asks and never answers.
 *
 * `onAccepted`/`onRefused` return nothing on purpose: the acceptance row's
 * transition has already been claimed and committed when they are called, and
 * a host that fails its half must not un-decide the acceptance.
 */
export interface MarketplaceOrderPort extends LogisticsOrderPort, LinkTargetOrderPort {
  /**
   * Judge a decision BEFORE its claim commits, inside the claim's
   * transaction: the stock check (and the draw) of an accept, anything the
   * host must refuse with its own code. A refusal writes nothing anywhere in
   * the call (the transaction rolls back). Called for every decision of a
   * `decide` call, ACCEPT and REJECT alike; never for an ingest (an arriving
   * order is never refused) nor for `recordStoreCancellation`.
   */
  admit(request: MarketplaceAdmissionRequest): Promise<MarketplaceAdmissionResult>;
  /**
   * Turn a normalized order into whatever this host sells; hand back its id.
   * `db` is the ingest's transaction client (the host's `transaction` port):
   * write the order through it: the order and the engine's acceptance row commit together or not at all.
   */
  create(
    clientId: string,
    order: NormalizedMarketplaceOrder,
    lines: readonly ResolvedOrderLine[],
    db: MarketplaceDb,
  ): Promise<string>;
  /** Does this catalog id exist and belong to this tenant? */
  catalogHas(clientId: string, subjectRef: string): Promise<boolean>;
  /**
   * OPTIONAL. Is `variationRef` a variation of the catalog id `subjectRef`,
   * and this tenant's? Asked before a SKU is mapped to a variation (FUT-4927);
   * `subjectRef` has already passed `catalogHas`. Absent: a mapping that names
   * a variation is refused, and mapping to the item alone works as before.
   */
  catalogHasVariation?(clientId: string, subjectRef: string, variationRef: string): Promise<boolean>;
  /** The store said yes, or the connection auto-accepts. */
  onAccepted(clientId: string, orderId: string): Promise<void>;
  /**
   * OPTIONAL. May an arriving order of this tenant be accepted automatically?
   * Asked once per NEW order of a connection with auto-accept on, before the
   * ingest's transaction (never for a redelivery, never with auto-accept off).
   * `false` declines the automatic acceptance: the order lands exactly as it
   * would with auto-accept off — AWAITING on the clock, no confirm queued, no
   * `onAccepted` — and a person decides it. The order itself is never refused.
   * A throw is logged and declines too. Absent: every auto-accept proceeds.
   * Answer it cheaply: it sits on the ingest path of every order.
   */
  mayAutoAccept?(clientId: string): Promise<boolean>;
  /** The store said no, the marketplace cancelled, or the clock lapsed. */
  onRefused(clientId: string, orderId: string, reason: MarketplaceRefusal): Promise<void>;
  /**
   * OPTIONAL. The marketplace CONFIRMED the store's own cancellation request
   * (the job's answer, or the marketplace's event). A host that requests first
   * and cancels on confirm runs its cancel here. When present it is called
   * INSTEAD of `onRefused(…, "CANCELLED")` for a cancellation the store asked
   * for; a cancellation the marketplace made on its own still reaches
   * `onRefused`. Absent (a 1.0.0 host): `onRefused(…, "CANCELLED")` as before.
   */
  onCancellationConfirmed?(clientId: string, orderId: string): Promise<void>;
  /**
   * OPTIONAL. The store's own cancellation request FAILED: refused (the job's
   * answer, the marketplace's event, or the last attempt) or timed out (the
   * outbound sweep, past the marketplace's window). Called once per request,
   * by the call that moved the row to FAILED. The pedido is still the
   * marketplace's: a person finishes it there (the app link). `detail`: its 4xx answer, else null.
   */
  onCancellationFailed?(clientId: string, orderId: string, reason: CancellationFailureReason, detail?: CancellationFailureDetail | null): Promise<void>;
  /**
   * OPTIONAL. The marketplace announced a step of an order the engine holds
   * (`DISPATCHED`, `CONCLUDED`), the connection follows the marketplace's
   * status, and the order is ACCEPTED with no cancellation request standing.
   * Move the order FORWARD to the step if it is not there yet, and never
   * otherwise: answer `unchanged` for an order already there or past it, or
   * one that has no such step. Idempotent by forward-only: a hook that throws
   * leaves the inbox row FAILED and the reconcile pass runs it again. Absent:
   * every lifecycle event is understood and ignored, as before FUT-4653.
   */
  onLifecycle?(
    clientId: string,
    orderId: string,
    event: NormalizedEvent,
    facts: MarketplaceLifecycleFacts,
  ): Promise<MarketplaceLifecycleAnswer>;
  /**
   * OPTIONAL. Does the order still hold this step: the card is at it or past
   * it, not canceled or failed. Asked by the status job right before it tells
   * the marketplace, so a step the store undid in the meantime is never sent.
   * Absent: the engine cannot tell, and sends nothing.
   */
  statusHolds?(clientId: string, orderId: string, step: StatusStep): Promise<boolean>;
  /**
   * OPTIONAL (FUT-5665). The marketplace's courier moved: named, on the way,
   * at the counter, holding the bag, or bringing it back. Store the facts on
   * the order; never move it (a `COLLECTED` moves through `onLifecycle`).
   * Idempotent: a redelivery is deduped, but the reconcile pass re-runs a
   * FAILED row. Asked for an ACCEPTED order only, whatever the connection's
   * `followStatus`. Absent: courier events are understood and ignored.
   */
  onCourier?(
    clientId: string,
    orderId: string,
    event: NormalizedCourierEvent,
    facts: MarketplaceCourierFacts,
  ): Promise<MarketplaceCourierAnswer>;
  /**
   * OPTIONAL (FUT-5665). The marketplace's verdict on the pickup code the host
   * sent with `engine.validatePickupCode`. Called once per job, after the
   * hand-over has committed: `INVALID` warns, it moves nothing. A throw is
   * logged. Absent: the verdict is only logged.
   */
  onPickupCodeValidated?(clientId: string, orderId: string, validation: PickupCodeValidation): Promise<void>;
  /**
   * OPTIONAL (FUT-6099). A dispute opened or closed on this order, after its
   * commit: the host refreshes its board and tells a person. A throw is
   * logged. Absent: only `publishChanged` is called.
   */
  onDispute?(clientId: string, orderId: string, change: MarketplaceDisputeChange): Promise<void>;
  /** Queue facts for a batch of orders, keyed by id. Missing ids are dropped. */
  summarize(
    clientId: string,
    orderIds: readonly string[],
  ): Promise<Map<string, MarketplaceOrderSummary>>;
}

/**
 * Sealing and opening a stored secret. The KEY is the host's. `open` THROWS on
 * a ciphertext that will not open: a row written under a rotated key must not
 * read as "no credentials", which would turn a key problem into an endpoint
 * that accepts unsigned deliveries.
 */
export interface MarketplaceSecretsPort {
  seal(plaintext: string): string;
  open(sealed: string): string;
}

/**
 * Defer one job run by wire name — the shape of `@12-apps/wiring/ports`'
 * `JobsEnqueuePort`. Never throws. The engine enqueues only its own
 * namespaced job (`marketplace.outbound`).
 */
export interface MarketplaceEnqueuePort {
  enqueue(
    name: string,
    payload: unknown,
    options?: { dedupeKey?: string; delayMs?: number },
  ): Promise<{ enqueued: boolean; reason?: string }>;
}

/** One archive or unarchive of a connection: who, when, what and why. */
export interface MarketplaceAuditEntry {
  clientId: string;
  /** Whoever the host resolved as the caller; null for a system act. */
  actorId: string | null;
  action: "marketplace.integration.archive" | "marketplace.integration.unarchive";
  provider: string;
  reason: string | null;
  at: Date;
}

/**
 * The host's audit trail. `db` is the transaction client of the write being
 * audited (the host's `transaction` port): write the line through it, so the
 * archive and its audit line commit together, and a failing audit rolls the
 * archive back.
 */
export interface MarketplaceAuditPort {
  record(entry: MarketplaceAuditEntry, db: MarketplaceDb): Promise<void>;
}

/** The clock, so a test or a replay decides what "now" is. */
export interface MarketplaceClockPort {
  now(): Date;
}

/** Where the engine says what it did — the wiring `LoggerPort` shape. */
export interface MarketplaceLogger {
  info(message: string, ...meta: unknown[]): void;
  warn(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
}

/**
 * The host's catalogue, as the catalogue publishing reads it (FUT-4768). The
 * engine never reads a host table: the host maps its product into the item
 * shape, at the moment the job sends it, so what goes out is the product as it
 * is now rather than as it was when the switch was turned on.
 */
export interface MarketplaceCataloguePort {
  /** These products as they go out, keyed by product id. Missing ids are products that no longer exist. */
  items(clientId: string, productIds: readonly string[], options?: CatalogueItemsOptions): Promise<Map<string, CatalogueItem>>;
  /** The bytes behind an item's photo, for a marketplace that takes an upload; null when they cannot be read. */
  image(url: string): Promise<CatalogueImage | null>;
}

/** Everything the host plugs in. */
export interface MarketplacePorts extends LogisticsPorts, ShippingPorts {
  db: () => Promise<MarketplaceDb>;
  /**
   * Run `fn` in ONE database transaction and hand it the transaction's client
   * (Prisma's interactive `$transaction`). A throw rolls everything back. Every
   * bulk write is all-or-nothing through this, and a decision's admission and
   * claim share it.
   */
  transaction: <T>(fn: (db: MarketplaceDb) => Promise<T>) => Promise<T>;
  order: MarketplaceOrderPort;
  secrets: MarketplaceSecretsPort;
  /** The only way the engine reaches a marketplace. Tests answer it with a fake. */
  http: MarketplaceHttp;
  enqueue: MarketplaceEnqueuePort;
  audit: MarketplaceAuditPort;
  clock: MarketplaceClockPort;
  logger: MarketplaceLogger;
  /**
   * Tell the staff surfaces something moved. Fire-and-forget: the engine never
   * awaits it, and a dead bus costs latency, never a transition.
   */
  publishChanged: (clientId: string) => void;
  /**
   * OPTIONAL (FUT-5798). The periodic check saw the authorization of a store's
   * centralized link arrive: the host hints that store's open screen to read
   * its link again. Payload-free; absent, the screen sees it on its next read.
   */
  publishLinkSeen?: (clientId: string, provider: string) => void;
  /**
   * OPTIONAL. How long a store's cancellation request may wait for the
   * marketplace's answer before the outbound sweep fails it as TIMEOUT, in
   * milliseconds, for every adapter. Absent: each adapter's own
   * `capabilities.cancellationAnswerWindowMs`; an adapter that states none is
   * only given up on after `OUTBOUND_GIVE_UP_MS`.
   */
  cancellationWindowMs?: number;
  /**
   * OPTIONAL. The host's catalogue, for publishing products to a marketplace's
   * catalogue. Absent: every catalogue call answers `UNSUPPORTED`.
   */
  catalogue?: MarketplaceCataloguePort;
  /**
   * OPTIONAL. The store's week, read when the job sends it (FUT-7394).
   * Absent: `sendOpeningHours` queues nothing.
   */
  openingHours?: MarketplaceOpeningHoursPort;
  appCredentials?: MarketplaceAppCredentialsPort; // OPTIONAL. The software's own app, to link a store (FUT-5613).
  /** The acceptance window a connection gets when it does not state its own. */
  defaultAckSlaSeconds: number;
  /** How many stored deliveries one reconciliation pass re-runs. */
  reconcileBatchSize: number;
  /** How many times a stored delivery may be re-run before it is retired. */
  maxInboxAttempts: number;
}

/** Everything a host hands `createMarketplaceEngine`. */
export interface MarketplaceEngineConfig extends MarketplacePorts {
  /** One per marketplace — `createIfoodAdapter(...)` and its siblings. */
  adapters: readonly MarketplaceAdapter[];
}

/** What every engine module is handed: the ports, the registry, the token cache. */
export interface EngineContext {
  ports: MarketplacePorts;
  registry: AdapterRegistry;
  tokens: AdapterTokenCache;
}
