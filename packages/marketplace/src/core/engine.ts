import {
  cancelAcceptance,
  expireLapsedAcceptances,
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
import type { CatalogueReadResult } from "./catalogue-read-port";
import type { CataloguePublicationView } from "./catalogue-store";
import { courierEngine } from "./courier";
import type { MarketplaceCourierEngine } from "./courier-port";
import { conformityEngine, type MarketplaceConformityEngine } from "./conformity";
import {
  runFetchOrder,
  type FetchOrderJobPayload,
  type FetchOrderOutcome,
} from "./fetch-order";
import { sweepOutbound, type OutboundSweepResult } from "./outbound-sweep";
import type {
  AdapterTokenCache,
  CancellationReason,
  MarketplaceAdapter,
  OutboundOrderRef,
} from "./adapter";
import { listRetryableInboxEvents, type PendingInboxEvent } from "./inbox";
import { ingestMarketplaceOrder, type IngestResult, type IngestSettings } from "./ingest";
import {
  listMarketplaceIntegrations,
  resolveIngestionTarget,
  saveMarketplaceIntegration,
  type IngestionTarget,
  type MarketplaceIntegrationView,
  type SaveMarketplaceIntegrationInput,
} from "./integration";
import {
  finishLink,
  linkState,
  linkedMerchants,
  selectLinkedMerchant,
  startLink,
  type LinkFailure,
  type LinkFinished,
  type LinkPendingView,
} from "./linking";
import type { LinkedMerchant } from "./linking-port";
import {
  appLinkState,
  cancelAppLink,
  checkAppLink,
  hasAppLinking,
  selectAppMerchant,
  startAppLink,
  sweepAppLinks,
  type AppLinkPendingView,
} from "./app-linking";

import { guardMerchantClaim, resolveTenantByMerchant } from "./merchant-claim";
import { listMarketplaceMenuLinks, type MarketplaceMenuLinkView } from "./menu-links";
import { runOutbound, type OutboundAttempt, type OutboundOutcome } from "./outbound";
import { informStatus, type InformStatusInput } from "./status-inform";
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
import type { MarketplaceProvider, NormalizedEvent, NormalizedMarketplaceOrder } from "./types";

/** A centralized attempt in the one pending shape the routes answer. */
const appPendingView = (pending: AppLinkPendingView): LinkPendingView => ({
  userCode: "",
  verificationUrl: pending.portalUrl,
  verificationUrlComplete: pending.portalUrl,
  expiresAt: pending.expiresAt,
  mode: "app",
  seenAt: pending.seenAt,
  checkedAt: pending.checkedAt,
});

/** Everything the mounted engine can do, with the ports and adapters bound in. */
export interface MarketplaceEngine extends MarketplaceCourierEngine, MarketplaceConformityEngine {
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

  /**
   * Whether this store can link this marketplace through the software's own
   * app (FUT-5613), and the linking it left in progress. `available` is false
   * when the adapter links nothing, the host configured no app for it, or the
   * link table is not composed: the store's own credentials still work.
   */
  linkState(input: {
    clientId: string;
    provider: MarketplaceProvider;
    environment?: "SANDBOX" | "PRODUCTION";
  }): Promise<{ available: boolean; pending: LinkPendingView | null }>;
  /** Ask for the portal code; the verifier stays sealed server-side. Replaces an earlier attempt. */
  startLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
    environment?: "SANDBOX" | "PRODUCTION";
  }): Promise<{ kind: "started"; pending: LinkPendingView } | LinkFailure>;
  /** Exchange the pasted authorization code for the store's tokens; select the merchant when only one. */
  finishLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
    authorizationCode: string;
    actorId: string | null;
    enabled?: boolean;
  }): Promise<LinkFinished | LinkFailure>;
  /** The merchants a linked connection's grant covers. */
  linkedMerchants(input: {
    clientId: string;
    provider: MarketplaceProvider;
  }): Promise<{ kind: "listed"; merchants: LinkedMerchant[] } | LinkFailure>;
  /** Choose the marketplace store of a linked connection whose grant covers several. */
  selectLinkedMerchant(input: {
    clientId: string;
    provider: MarketplaceProvider;
    merchantId: string;
    /** Who picked it, for the audit line of a connection unarchived by the pick (centralized linking). */
    actorId?: string | null;
  }): Promise<{ kind: "selected"; integration: MarketplaceIntegrationView } | LinkFailure>;
  /**
   * Centralized linking (FUT-5798): ask the app's list NOW ("Já autorizei ·
   * verificar agora", the screen's first read and every read after a hint),
   * renewing the attempt. Refused UNAVAILABLE for a marketplace that links
   * through codes.
   */
  checkLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
  }): Promise<{ kind: "checked"; pending: LinkPendingView | null; merchants: LinkedMerchant[] } | LinkFailure>;
  /** End this store's linking in progress (Cancelar). Nothing else changes. */
  cancelLink(input: { clientId: string; provider: MarketplaceProvider }): Promise<void>;
  /**
   * The host's periodic job (every 30 s): every centralized attempt still
   * waiting asks the app's list; answers the stores whose authorization this
   * pass saw, for the host to hint their screens. Asks nothing when none waits.
   */
  sweepLinks(input?: { half?: boolean }): Promise<{ seen: { clientId: string; provider: string }[]; waiting: number }>;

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

  /** Expire every order whose deadline has passed, across all tenants. */
  expireLapsed(now?: Date): Promise<ExpirySweepResult>;
  /** Deliveries recorded but never processed, oldest first. */
  retryable(): Promise<PendingInboxEvent[]>;
  /** Re-run one stored delivery against the store's CURRENT settings. */
  reprocess(event: PendingInboxEvent): Promise<DeliveryOutcome>;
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
  const tokens: AdapterTokenCache = new Map();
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
    ingest: (input) => ingestMarketplaceOrder(ctx, input),
    deliver: (input) => processDelivery(ctx, input),

    integrations: (clientId, options) => listMarketplaceIntegrations(ctx, clientId, options),
    saveIntegration: (input) =>
      guardMerchantClaim(ctx, { ...input, merchantId: input.externalMerchantId }, async () =>
        saveMarketplaceIntegration(ctx, input, await ports.db()),
      ),
    upsertIntegrations: (input) => upsertIntegrations(ctx, input),
    linkState: async (input) => {
      if (!hasAppLinking(ctx, input.provider)) return linkState(ctx, input);
      const state = await appLinkState(ctx, input);
      return { available: state.available, pending: state.pending ? appPendingView(state.pending) : null };
    },
    startLink: async (input) => {
      if (!hasAppLinking(ctx, input.provider)) return startLink(ctx, input);
      const started = await startAppLink(ctx, input);
      return started.kind === "started" ? { kind: "started", pending: appPendingView(started.pending) } : started;
    },
    finishLink: (input) =>
      hasAppLinking(ctx, input.provider)
        ? Promise.resolve<LinkFailure>({ kind: "refused", code: "UNAVAILABLE", status: null, message: "this marketplace links without a code" })
        : finishLink(ctx, input),
    linkedMerchants: async (input) => {
      if (!hasAppLinking(ctx, input.provider)) return linkedMerchants(ctx, input);
      const checked = await checkAppLink(ctx, input);
      return checked.kind === "checked" ? { kind: "listed", merchants: checked.merchants } : checked;
    },
    selectLinkedMerchant: (input) =>
      hasAppLinking(ctx, input.provider) ? selectAppMerchant(ctx, input) : selectLinkedMerchant(ctx, input),
    checkLink: async (input) => {
      if (!hasAppLinking(ctx, input.provider)) return { kind: "refused", code: "UNAVAILABLE", status: null, message: null };
      const checked = await checkAppLink(ctx, input);
      return checked.kind === "checked" ? { ...checked, pending: checked.pending ? appPendingView(checked.pending) : null } : checked;
    },
    cancelLink: (input) => cancelAppLink(ctx, input),
    sweepLinks: (input) => sweepAppLinks(ctx, input),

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

    expireLapsed: (now) => expireLapsedAcceptances(ctx, now ?? ports.clock.now()),
    retryable: () => listRetryableInboxEvents(ctx),
    reprocess: (event) => reprocessStoredDelivery(ctx, event),
    sweepOutbound: (now) => sweepOutbound(ctx, now ?? ports.clock.now()),
    runOutbound: (payload, attempt) => runOutbound(ctx, payload, attempt),
    runFetchOrder: (payload, attempt) => runFetchOrder(ctx, payload, attempt),
    informStatus: (input) => informStatus(ctx, input),
    ...{ ...courierEngine(ctx), ...conformityEngine(ctx) },

    // Null too when the host bound no catalogue port: nothing could be published.
    catalogueMode: (provider) => (ports.catalogue ? (registry.get(provider)?.catalogue?.mode ?? null) : null),
    publish: (input) => publishToCatalogue(ctx, input),
    withdraw: (input) => withdrawFromCatalogue(ctx, input),
    catalogueState: (input) => readCatalogueState(ctx, input),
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
