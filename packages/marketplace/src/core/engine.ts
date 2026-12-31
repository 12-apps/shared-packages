import { saveConnection } from "./after-link";
import { deliveryCodeEngine, type MarketplaceDeliveryCodeEngine } from "./delivery-code";
import { merchantEngine, type MarketplaceMerchantEngine } from "./merchant";
import { categoryRemovalEngine } from "./category-removal";
import type { MarketplaceCategoryRemovalEngine } from "./category-removal-port";
import { categorySyncEngine, type MarketplaceCategorySyncEngine } from "./category-sync";
import { openingHoursEngine, type MarketplaceOpeningHoursEngine } from "./opening-hours";
import {
  cancelAcceptance,
  listPendingAcceptances,
  type ExpirySweepResult,
  type PendingAcceptance,
} from "./acceptance";
import {
  upsertIntegrations,
  upsertMenuLinks,
  type BulkResult,
  type IntegrationRowInput,
  type MenuLinkRowInput,
} from "./bulk";
import {
  decideMany,
  decideOne,
  recordStoreCancellation,
  type DecideManyResult,
  type DecisionInput,
  type DecisionResult,
} from "./decisions";
import {
  publishToCatalogue,
  readCatalogueDocument,
  readCatalogueState,
  withdrawFromCatalogue,
  type CatalogueActionResult,
  type CatalogueDocumentResult,
  type CataloguePublishInput,
  type CatalogueTarget,
} from "./catalogue";
import { runCatalogue, type CatalogueJobPayload, type CatalogueOutcome } from "./catalogue-job";
import type { CatalogueMenuOptions } from "./catalogue-port";
import { readMarketplaceCatalogue } from "./catalogue-read";
import {
  readCatalogueChanges,
  type CatalogueChangesInput,
  type CataloguePendingChanges,
} from "./catalogue-resend";
import type { CatalogueReadResult } from "./catalogue-read-port";
import type { CataloguePublicationView } from "./catalogue-store";
import { courierEngine } from "./courier";
import type { MarketplaceCourierEngine } from "./courier-port";
import { conformityEngine, type MarketplaceConformityEngine } from "./conformity";
import { linkEngine, type MarketplaceLinkEngine } from "./link-engine";
import { disputeEngine, type MarketplaceDisputeEngine } from "./dispute-engine";
import {
  runFetchOrder,
  type FetchOrderJobPayload,
  type FetchOrderOutcome,
} from "./fetch-order";
import { expireLapsed } from "./expiry-sweep";
import { sweepOutbound, type OutboundSweepResult } from "./outbound-sweep";
import type { CancellationReason, MarketplaceAdapter, OutboundOrderRef } from "./adapter";
import type { AdapterTokenCache } from "./token-cache-port";
import { listRetryableInboxEvents, type PendingInboxEvent } from "./inbox";
import { ingestMarketplaceOrder, type IngestResult, type IngestSettings } from "./ingest";
import {
  listMarketplaceIntegrations,
  resolveIngestionTarget,
  type IngestionTarget,
  type MarketplaceIntegrationView,
  type SaveMarketplaceIntegrationInput,
} from "./integration";
import { resolveTenantByMerchant } from "./merchant-claim";
import { resolveDeliveryOwner, type DeliveryOwner } from "./delivery-owner";
import { pollEvents, type EventsPollSummary } from "./events-poll";
import { listMarketplaceMenuLinks, type MarketplaceMenuLinkView } from "./menu-links";
import { runOutbound, type OutboundAttempt, type OutboundOutcome } from "./outbound";
import { informStatus, type InformStatusInput } from "./status-inform";
import { logisticsEngine, type MarketplaceLogisticsEngine } from "./logistics";
import { shippingEngine, type MarketplaceShippingEngine } from "./shipping";
import {
  availabilityState,
  pauseStore,
  resumeStore,
  type PauseStoreInput,
  type PauseStoreResult,
  type ResumeOutcome,
  type StoreAvailabilityView,
} from "./pause";
import { runAvailability, type AvailabilityOutcome } from "./pause-job";
import type { AvailabilityJobPayload } from "./pause-store";
import { sweepAvailability, type AvailabilitySweepResult } from "./pause-sweep";
import type { OutboundJobPayload } from "./outbound-queue";
import {
  normalizeEvent,
  processDelivery,
  reprocessStoredDelivery,
  type DeliveryOutcome,
} from "./pipeline";
import type { EngineContext, MarketplaceEngineConfig } from "./ports";
import { createAdapterRegistry, suggestReason } from "./registry";
import { readOrderStates, type MarketplaceOrderState } from "./state";
import { sharedTokenCache } from "./token-store";
import type { MarketplaceProvider, NormalizedEvent, NormalizedMarketplaceOrder } from "./types";

/** Everything the mounted engine can do, with the ports and adapters bound in. */
export interface MarketplaceEngine
  extends MarketplaceCourierEngine,
    MarketplaceConformityEngine,
    MarketplaceLinkEngine,
    MarketplaceDisputeEngine,
    MarketplaceLogisticsEngine,
    MarketplaceShippingEngine,
    MarketplaceDeliveryCodeEngine,
    MarketplaceMerchantEngine,
    MarketplaceOpeningHoursEngine,
    MarketplaceCategorySyncEngine,
    MarketplaceCategoryRemovalEngine {
  /** Every registered marketplace, in registration order. */
  providers(): readonly MarketplaceProvider[];
  /** Whether a provider id (a URL segment, a body field) names a registered adapter. */
  knows(provider: string): provider is MarketplaceProvider;
  /** The adapter itself: its capabilities, reasons and app link. Null when unknown. */
  adapter(provider: string): MarketplaceAdapter | null;
  /** The marketplace's reasons, static and offline. Empty when unknown. */
  reasons(provider: string): readonly CancellationReason[];
  /** The reason a host preselects, given whether the order is short of an item. */
  suggestReason(provider: string, input: { itemUnavailable: boolean }): CancellationReason | null;
  /** Where a person goes to act on the marketplace's side. Null when unknown. */
  appLink(provider: string, order: Pick<OutboundOrderRef, "externalOrderId" | "externalDisplayId">): string | null;

  /** Turn a raw payload into the canonical shape, or null if nothing does. */
  normalize(provider: string, payload: unknown): NormalizedEvent | null;
  /** Read the provider's signature header off a request. */
  readSignature(provider: string, header: (name: string) => string | null): string | null;
  /** Verify a delivery. An unknown provider is never verified, so never accepted. */
  verifySignature(provider: string, rawBody: string, signature: string | null, secret: string | null): boolean;
  /** Which tenant a delivery belongs to, from the merchant id it names. */
  tenantFor(provider: MarketplaceProvider, externalMerchantId: string): Promise<string | null>;
  /** The connection behind one (tenant, marketplace), for the ingestion path. */
  target(clientId: string, provider: MarketplaceProvider): Promise<IngestionTarget | null>;
  /**
   * The store a delivery naming this merchant belongs to, and its connection:
   * the ONE lookup the app's webhook and the events poll share (FUT-7392).
   * Null when no single live connection holds the merchant.
   */
  owner(provider: MarketplaceProvider, externalMerchantId: string | null): Promise<DeliveryOwner | null>;
  /** Ingest ONE already-normalized order, bypassing the inbox. Idempotent. */
  ingest(input: {
    clientId: string;
    order: NormalizedMarketplaceOrder;
    settings: IngestSettings;
    now?: Date;
  }): Promise<IngestResult>;
  /** Record and act on one delivery. Never throws. */
  deliver(input: {
    clientId: string | null;
    event: NormalizedEvent;
    payload: unknown;
    settings: IngestSettings | null;
    now?: Date;
  }): Promise<DeliveryOutcome>;

  /** This store's connections, secrets withheld; archived ones only when asked. */
  integrations(
    clientId: string,
    options?: { providers?: readonly string[]; includeArchived?: boolean },
  ): Promise<MarketplaceIntegrationView[]>;
  /** Create or patch ONE connection (the bulk call's single-row form, with no audit). Throws MarketplaceMerchantTakenError. */
  saveIntegration(input: SaveMarketplaceIntegrationInput): Promise<MarketplaceIntegrationView>;
  /** Create, patch, archive or unarchive many connections, all-or-nothing. */
  upsertIntegrations(input: {
    clientId: string;
    actorId: string | null;
    rows: readonly IntegrationRowInput[];
    validateOnly?: boolean;
  }): Promise<BulkResult<MarketplaceIntegrationView>>;

  /** The SKU map. `unmappedOnly` is the store's attention list; `ids` narrows. */
  menuLinks(input: {
    clientId: string;
    provider?: MarketplaceProvider;
    unmappedOnly?: boolean;
    ids?: readonly string[];
  }): Promise<MarketplaceMenuLinkView[]>;
  /** Map or unmap many SKUs, all-or-nothing. */
  upsertMenuLinks(input: {
    clientId: string;
    rows: readonly MenuLinkRowInput[];
    validateOnly?: boolean;
  }): Promise<BulkResult<MarketplaceMenuLinkView>>;
  /** Map or unmap ONE SKU. `null` = the catalog id is not this tenant's. */
  setMenuLink(input: { clientId: string } & MenuLinkRowInput): Promise<MarketplaceMenuLinkView | null>;

  /** Orders still on the clock, soonest deadline first; `orderIds` narrows. */
  pending(clientId: string, orderIds?: readonly string[]): Promise<PendingAcceptance[]>;
  /** Decide many orders, all-or-nothing, the host admitting each inside the claim's transaction. */
  decideMany(input: {
    clientId: string;
    decisions: readonly DecisionInput[];
    validateOnly?: boolean;
    now?: Date;
  }): Promise<DecideManyResult>;
  /** Decide ONE order (`decideMany` with one decision). */
  decide(input: { clientId: string; now?: Date } & DecisionInput): Promise<DecisionResult>;
  /** The store cancelled through the host's own cancel: stamp and queue the request. */
  recordStoreCancellation(input: {
    clientId: string;
    orderId: string;
    reasonCode?: string | null;
    offendingSkus?: readonly string[];
    now?: Date;
  }): Promise<DecisionResult>;
  /** The marketplace cancelled an order we already have. */
  cancel(input: {
    clientId: string;
    provider: MarketplaceProvider;
    externalOrderId: string;
    now?: Date;
  }): Promise<boolean>;
  /** Where each of these orders' acceptance and cancellation stand. */
  orderStates(clientId: string, orderIds: readonly string[]): Promise<Map<string, MarketplaceOrderState>>;

  /** Expire every order and every dispute whose deadline has passed, across all tenants; the result counts the orders. */
  expireLapsed(now?: Date): Promise<ExpirySweepResult>;
  /** Deliveries recorded but never processed, oldest first. */
  retryable(): Promise<PendingInboxEvent[]>;
  /** Re-run one stored delivery against the store's CURRENT settings. */
  reprocess(event: PendingInboxEvent): Promise<DeliveryOutcome>;
  /**
   * Poll the pending events of every store linked through the app, record each
   * as its webhook delivery would be, and acknowledge every polled id (the
   * `marketplace.events-poll` job's body, FUT-7392).
   */
  pollEvents(): Promise<EventsPollSummary>;
  /** Re-queue every outbound call still owed (the `marketplace.outbound-sweep` job's body). */
  sweepOutbound(now?: Date): Promise<OutboundSweepResult>;
  /** Run one queued outbound call (the `marketplace.outbound` job's body). */
  runOutbound(payload: OutboundJobPayload, attempt: OutboundAttempt): Promise<OutboundOutcome>;
  /**
   * Tell the marketplace the order reached a step (FUT-4653): ONE enqueue of
   * the `marketplace.outbound` job, action `status`. Never throws, runs no
   * statement and calls nobody: the job decides everything else. True when the
   * queue took it.
   */
  informStatus(input: InformStatusInput): Promise<boolean>;
  /** Fetch and ingest one announced order (the `marketplace.fetch-order` job's body). */
  runFetchOrder(payload: FetchOrderJobPayload, attempt: OutboundAttempt): Promise<FetchOrderOutcome>;

  /**
   * How this marketplace's catalogue is published (`push`, `pull`), or null
   * when it cannot be: the adapter states no catalogue, or the host bound no
   * catalogue port (FUT-4768).
   */
  catalogueMode(provider: string): "push" | "pull" | null;
  /** Put a product in a marketplace's catalogue (or send it again), with an optional price for it. Queued. */
  publish(input: CataloguePublishInput): Promise<CatalogueActionResult>;
  /** Take a product out of a marketplace's catalogue. Queued. */
  withdraw(input: CatalogueTarget): Promise<CatalogueActionResult>;
  /** Where these products stand on these marketplaces, in one read. */
  catalogueState(input: {
    clientId: string;
    productIds: readonly string[];
    providers?: readonly string[];
  }): Promise<CataloguePublicationView[]>;
  /**
   * What these products have that their publication on a push marketplace
   * does not (FUT-7396): one entry per publication in its catalogue now, its
   * changes empty when the marketplace shows it as it is here. Two reads.
   */
  catalogueChanges(input: CatalogueChangesInput): Promise<CataloguePendingChanges[]>;
  /** The menu part of the document a PULL marketplace reads, for the host to serve. */
  catalogueDocument(input: {
    clientId: string;
    provider: MarketplaceProvider;
    options: CatalogueMenuOptions;
  }): Promise<CatalogueDocumentResult>;
  /**
   * Read the menu the store keeps on a marketplace, through its own
   * connection (FUT-951): the snapshot, a final refusal, or a `retry` (429,
   * 5xx, a timeout). Calls the marketplace at once; nothing is queued.
   */
  readCatalogue(input: { clientId: string; provider: MarketplaceProvider; now?: Date }): Promise<CatalogueReadResult>;
  /** Run one queued publish or withdraw (the `marketplace.catalogue` job's body). */
  runCatalogue(payload: CatalogueJobPayload, attempt: OutboundAttempt): Promise<CatalogueOutcome>;

  /**
   * The kitchen paused (or renewed its pause): close the store until `until`
   * on every live connection whose marketplace can be paused (FUT-4851).
   * Idempotent: the `until` already standing does nothing; any other, an
   * earlier one included, renews the closure.
   */
  pauseStore(input: PauseStoreInput): Promise<PauseStoreResult>;
  /** The kitchen's pause is over: delete every closure the engine created, and nothing else. */
  resumeStore(input: {
    clientId: string;
    now?: Date;
  }): Promise<{ marketplaces: { provider: MarketplaceProvider; outcome: ResumeOutcome }[] }>;
  /** Where the store's pause stands on each marketplace, for the screen. */
  availabilityState(clientId: string): Promise<StoreAvailabilityView[]>;
  /** Bring one marketplace in line with the last ask (the `marketplace.availability` job's body). */
  runAvailability(payload: AvailabilityJobPayload, attempt: OutboundAttempt): Promise<AvailabilityOutcome>;
  /** Expire, re-queue and give up on store pauses (the `marketplace.availability-sweep` job's body). */
  sweepAvailability(now?: Date): Promise<AvailabilitySweepResult>;
}

/**
 * Mount the engine onto a host.
 *
 * Every port is REQUIRED and there are no defaults: a default would let a
 * second host silently inherit the first one's answers. The adapter list is
 * validated here (`createAdapterRegistry`), so a malformed adapter fails at
 * boot rather than on the first order it would have mangled.
 */
export function createMarketplaceEngine(config: MarketplaceEngineConfig): MarketplaceEngine {
  const { adapters, ...ports } = config;
  const registry = createAdapterRegistry(adapters);
  const tokens: AdapterTokenCache = ports.tokenStore ? sharedTokenCache({ ...ports, tokenStore: ports.tokenStore }) : new Map();
  const ctx: EngineContext = { ports, registry, tokens };

  return {
    providers: () => registry.providers(),
    knows: (provider): provider is MarketplaceProvider => registry.has(provider),
    adapter: (provider) => registry.get(provider),
    reasons: (provider) => registry.get(provider)?.cancellationReasons() ?? [],
    suggestReason: (provider, input) => {
      const adapter = registry.get(provider);
      return adapter ? suggestReason(adapter, input) : null;
    },
    appLink: (provider, order) => registry.get(provider)?.appLink(order) ?? null,

    normalize: (provider, payload) => normalizeEvent(ctx, provider, payload),
    readSignature: (provider, header) => registry.get(provider)?.readSignature(header) ?? null,
    // An unknown provider cannot be verified, so it is not accepted: trusting
    // what cannot be checked is how an unsigned endpoint ships by omission.
    verifySignature: (provider, rawBody, signature, secret) =>
      registry.get(provider)?.verifySignature(rawBody, signature, secret) ?? false,
    tenantFor: (provider, externalMerchantId) =>
      resolveTenantByMerchant(ctx, provider, externalMerchantId),
    target: (clientId, provider) => resolveIngestionTarget(ctx, clientId, provider),
    owner: (provider, externalMerchantId) => resolveDeliveryOwner(ctx, provider, externalMerchantId),
    ingest: (input) => ingestMarketplaceOrder(ctx, input),
    deliver: (input) => processDelivery(ctx, input),

    integrations: (clientId, options) => listMarketplaceIntegrations(ctx, clientId, options),
    saveIntegration: (input) => saveConnection(ctx, input),
    upsertIntegrations: (input) => upsertIntegrations(ctx, input),

    menuLinks: (input) => listMarketplaceMenuLinks(ctx, input),
    upsertMenuLinks: (input) => upsertMenuLinks(ctx, input),
    setMenuLink: async ({ clientId, ...row }) => {
      const result = await upsertMenuLinks(ctx, { clientId, rows: [row] });
      return result.kind === "saved" ? (result.rows[0] ?? null) : null;
    },

    pending: (clientId, orderIds) => listPendingAcceptances(ctx, clientId, orderIds),
    decideMany: (input) => decideMany(ctx, input),
    decide: (input) => decideOne(ctx, input),
    recordStoreCancellation: (input) => recordStoreCancellation(ctx, input),
    cancel: (input) => cancelAcceptance(ctx, input),
    orderStates: (clientId, orderIds) => readOrderStates(ctx, clientId, orderIds),

    expireLapsed: (now) => expireLapsed(ctx, now ?? ports.clock.now()),
    retryable: () => listRetryableInboxEvents(ctx),
    reprocess: (event) => reprocessStoredDelivery(ctx, event),
    pollEvents: () => pollEvents(ctx),
    sweepOutbound: (now) => sweepOutbound(ctx, now ?? ports.clock.now()),
    runOutbound: (payload, attempt) => runOutbound(ctx, payload, attempt),
    runFetchOrder: (payload, attempt) => runFetchOrder(ctx, payload, attempt),
    informStatus: (input) => informStatus(ctx, input),
    ...{ ...courierEngine(ctx), ...conformityEngine(ctx), ...linkEngine(ctx), ...disputeEngine(ctx), ...logisticsEngine(ctx), ...shippingEngine(ctx), ...deliveryCodeEngine(ctx), ...merchantEngine(ctx), ...openingHoursEngine(ctx), ...categorySyncEngine(ctx), ...categoryRemovalEngine(ctx) },

    // Null too when the host bound no catalogue port: nothing could be published.
    catalogueMode: (provider) => (ports.catalogue ? (registry.get(provider)?.catalogue?.mode ?? null) : null),
    publish: (input) => publishToCatalogue(ctx, input),
    withdraw: (input) => withdrawFromCatalogue(ctx, input),
    catalogueState: (input) => readCatalogueState(ctx, input),
    catalogueChanges: (input) => readCatalogueChanges(ctx, input),
    catalogueDocument: (input) => readCatalogueDocument(ctx, input),
    runCatalogue: (payload, attempt) => runCatalogue(ctx, payload, attempt),
    readCatalogue: (input) => readMarketplaceCatalogue(ctx, input),

    pauseStore: (input) => pauseStore(ctx, input),
    resumeStore: (input) => resumeStore(ctx, input),
    availabilityState: (clientId) => availabilityState(ctx, clientId),
    runAvailability: (payload, attempt) => runAvailability(ctx, payload, attempt),
    sweepAvailability: (now) => sweepAvailability(ctx, now ?? ports.clock.now()),
  };
}
