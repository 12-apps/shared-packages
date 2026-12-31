/**
 * `@12-apps/marketplace` — ONE integration engine for every marketplace.
 *
 * The owner's two rules, which shape everything in this package:
 *
 * 1. "The integration engine must be the same for all integrations: iFood,
 *    Rappi, 99. Only an adapter is made for each one, to connect to the base
 *    engine."
 * 2. "This base engine must be a separate lib that implements the wiring
 *    package."
 *
 * So: the engine (this entry) holds the inbox, the pipeline, ingest, the
 * acceptance clock and its sweep, the SKU map, the integration settings and
 * the outbound engine, and knows no marketplace by name. Each marketplace is
 * an adapter at its own subpath (`@12-apps/marketplace/ifood`,
 * `@12-apps/marketplace/99food`, `@12-apps/marketplace/keeta`,
 * `@12-apps/marketplace/rappi`), registered at
 * mount. The wiring manifests are at `./manifest` and `./manifest/server`.
 *
 * Everything the engine needs from its host is a required port with no
 * default (`MarketplacePorts`); see ADOPTING.md for the full list.
 */

export { createMarketplaceEngine, type MarketplaceEngine } from "./core/engine";
export { stableUuid } from "./core/catalogue-ids";
export {
  answered,
  outboundResultOf,
  tokenGrantResultOf,
  type AdapterCallContext,
  type AdapterGrant,
  type CancellationReason,
  type CancellationRequestInput,
  type FetchOrderResult,
  type MarketplaceAdapter,
  type MarketplaceCapabilities,
  type MarketplaceCredentials,
  type MarketplaceHttp,
  type MarketplaceHttpRequest,
  type MarketplaceHttpResponse,
  type MarketplaceAcknowledgement,
  type OrderCancellationReason,
  type OrderCancellationReasonsResult,
  type PresenceProbe,
  type OutboundOrderRef,
  type StatusFacts,
  type StatusStep,
  type OutboundResult,
} from "./core/adapter";
export type { AdapterTokenCache, CachedToken } from "./core/token-cache-port";
export { cachedToken, callMerchantId, forgetToken, merchantTokenKey, singleFlightToken, type TokenPurchase } from "./core/adapter-token";
export { pacedCall, paceWaitMs, type PacedAnswer } from "./core/call-pace";
export { parseJsonSafeIntegers } from "./core/json-safe-integers";
export {
  createAdapterRegistry,
  MarketplaceAdapterRegistrationError,
  resolveReason,
  suggestReason,
  type AdapterRegistry,
} from "./core/registry";
export type {
  MarketplaceAdmission,
  MarketplaceAdmissionRequest,
  MarketplaceAdmissionResult,
  CancellationFailureReason,
  MarketplaceAuditEntry,
  MarketplaceAuditPort,
  MarketplaceCataloguePort,
  MarketplaceClockPort,
  MarketplaceDb,
  MarketplaceEngineConfig,
  MarketplaceEnqueuePort,
  MarketplaceLifecycleAnswer,
  MarketplaceLifecycleFacts,
  MarketplaceLogger,
  MarketplaceOrderPort,
  MarketplaceOrderSummary,
  MarketplacePorts,
  MarketplaceRefusal,
  MarketplaceSecretsPort,
  ResolvedOrderLine,
} from "./core/ports";
export { type MarketplaceTokenStore } from "./core/token-store";
export {
  PROVIDER_ID_PATTERN,
  normalizedLineTotalCents,
  type CancellationOutcome,
  type MarketplaceDeliveredBy,
  type MarketplaceDiscountSponsor,
  type MarketplaceOrderType,
  type MarketplaceProvider,
  type NormalizedAddress,
  type NormalizedBuyer,
  type MarketplaceLifecycle,
  type MarketplaceCourier,
  type MarketplaceCourierStep,
  type MarketplaceCourierVehicle,
  type NormalizedCourierEvent,
  type NormalizedEvent,
  type NormalizedMarketplaceOrder,
  type NormalizedOrderDiscount,
  type NormalizedOrderLine,
  type NormalizedLineOption,
  type MarketplacePaymentMethod,
  type NormalizedPaymentMethod,
  type NormalizedPayments,
  type NormalizedOrderFee,
} from "./core/types";
export type {
  AcceptanceStatus,
  CancellationStatus,
  ExpirySweepResult,
  PendingAcceptance,
} from "./core/acceptance";
export type {
  AcceptanceDecision,
  DecidedRow,
  DecideManyResult,
  DecisionInput,
  DecisionResult,
} from "./core/decisions";
export type { DecisionProblem, DecisionProblemCode } from "./core/cancellation";
export type {
  BulkProblem,
  BulkProblemCode,
  BulkResult,
  IntegrationRowInput,
  MenuLinkRowInput,
} from "./core/bulk";
export {
  OUTBOUND_GIVE_UP_MS,
  OUTBOUND_STALE_MS,
  type OutboundSweepResult,
} from "./core/outbound-sweep";
export type { PendingInboxEvent } from "./core/inbox";
export type { IngestResult, IngestSettings } from "./core/ingest";
export type {
  IngestionTarget,
  MarketplaceIntegrationView,
  SaveMarketplaceIntegrationInput,
} from "./core/integration";
export { MarketplaceMerchantTakenError } from "./core/merchant-claim";
export type { MarketplaceMenuLinkView } from "./core/menu-links";
export {
  OutboundRetryError,
  type OutboundAttempt,
  type OutboundOutcome,
} from "./core/outbound";
export {
  MARKETPLACE_OUTBOUND_JOB,
  outboundDedupeKey,
  type OutboundAction,
  type OutboundJobPayload,
} from "./core/outbound-queue";
export type { DeliveryOutcome } from "./core/pipeline";
export type { InformStatusInput } from "./core/status-inform";
export type {
  CourierTrackingCallResult,
  CourierTrackingResult,
  MarketplaceCourierAnswer,
  MarketplaceCourierApi,
  MarketplaceCourierEngine,
  MarketplaceCourierFacts,
  MarketplaceCourierTracking,
  PickupCodeCallResult,
  PickupCodeValidation,
  ValidatePickupCodeInput,
} from "./core/courier-port";
export type {
  DisputeAlternative,
  DisputeAlternativeType,
  DisputeAnswer,
  DisputeAnswerResult,
  DisputeFailureCode,
  DisputeItem,
  DisputeOutcome,
  DisputeReason,
  MarketplaceDisputeApi,
  MarketplaceDisputeChange,
  MarketplaceDisputeDelegate,
  NormalizedDisputeEvent,
  NormalizedDisputeOpened,
  NormalizedDisputeSettled,
} from "./core/dispute-port";
export type { LinkTargetOrderPort, MarketplaceLinkTarget } from "./core/link-target-port";
export type { LinksChangedPorts, MarketplaceLinkKey } from "./core/links-changed-port";
export {
  MARKETPLACE_DISPUTE_ANSWER_JOB,
  disputeView,
  type DisputeAnswerView,
  type DisputeRow,
  type DisputeStatus,
  type MarketplaceDisputeView,
} from "./core/dispute-store";
export type { AnswerDisputeResult, DisputeAnswerInput, DisputeRefusalCode } from "./core/disputes";
export type { MarketplaceDisputeEngine } from "./core/dispute-engine";
export { DisputeAnswerRetryError, type DisputeAnswerJobPayload, type DisputeAnswerOutcome } from "./core/dispute-job";
export {
  FetchOrderRetryError,
  MARKETPLACE_FETCH_ORDER_JOB,
  type FetchOrderJobPayload,
  type FetchOrderOutcome,
} from "./core/fetch-order";
export type { MarketplaceOrderState } from "./core/state";
export {
  AcknowledgeRetryError,
  MARKETPLACE_ACKNOWLEDGE_JOB,
  type AcknowledgeJobPayload,
  type AcknowledgeOutcome,
} from "./core/acknowledge";
export {
  CancellationReasonsRetryError,
  MARKETPLACE_CANCELLATION_REASONS_JOB,
  type CancellationReasonsJobPayload,
  type CancellationReasonsOutcome,
} from "./core/order-reasons";
export { CONFIRMED_BEFORE_ORDER } from "./core/marketplace-confirmed";
export type { MarketplaceConformityEngine } from "./core/conformity";
export {
  CatalogueRetryError,
  catalogueDedupeKey,
  MARKETPLACE_CATALOGUE_JOB,
  type CatalogueAction,
  type CatalogueJobPayload,
  type CatalogueOutcome,
} from "./core/catalogue-job";
export type {
  CatalogueActionResult,
  CatalogueDocumentResult,
  CataloguePublishInput,
  CatalogueRefusalCode,
  CatalogueTarget,
} from "./core/catalogue";
export { catalogueChanges, needsWholeItem, sentItemOf } from "./core/catalogue-changes";
export type { CatalogueChange, CatalogueChangeKind, CatalogueSent } from "./core/catalogue-changes";
export type { CatalogueChangesInput, CataloguePendingChanges } from "./core/catalogue-resend";
export type {
  CatalogueCallContext,
  CatalogueFailure,
  CatalogueImage,
  CatalogueItem,
  CatalogueItemOut,
  CatalogueItemRef,
  CatalogueMenuEntry,
  CatalogueItemsOptions,
  CatalogueMenuOptions,
  CatalogueOption,
  CatalogueOptionGroup,
  CatalogueSentGroup,
  CatalogueSentItem,
  CatalogueSentOption,
  CatalogueSentOptions,
  CatalogueStoredImage,
  CatalogueWarningCode,
  CataloguePartialSend,
  CataloguePublishResult,
  MarketplaceCatalogue,
  PullCatalogue,
  PushCatalogue,
} from "./core/catalogue-port";
export { centsFromMajor } from "./core/catalogue-read-port";
export type {
  CatalogueReadContext,
  CatalogueReader,
  CatalogueReadNotice,
  CatalogueReadRefusalCode,
  CatalogueReadResult,
  CatalogueReadWarning,
  CatalogueReadWarningCode,
  CatalogueSnapshot,
  CatalogueSnapshotCategory,
  CatalogueSnapshotItem,
  CatalogueSnapshotOption,
  CatalogueSnapshotOptionGroup,
} from "./core/catalogue-read-port";
export type {
  CatalogueFailedAction,
  CatalogueFailureCode,
  CataloguePublicationView,
  CatalogueStatus,
} from "./core/catalogue-store";
export { CATALOGUE_GIVE_UP_MS, CATALOGUE_STALE_MS } from "./core/catalogue-sweep";
export type {
  MarketplaceAvailability,
  StorePauseRef,
  StorePauseRequest,
  StorePauseResult,
} from "./core/pause-port";
export type {
  PauseOutcome,
  PauseStoreInput,
  PauseStoreResult,
  ResumeOutcome,
  StoreAvailabilityView,
} from "./core/pause";
export { AvailabilityRetryError, type AvailabilityOutcome } from "./core/pause-job";
export {
  MARKETPLACE_AVAILABILITY_JOB,
  STORE_PAUSE_LEASE_MS,
  availabilityDedupeKey,
  type AvailabilityJobPayload,
  type StorePauseFailureCode,
  type StorePauseState,
  type StorePauseWanted,
} from "./core/pause-store";
export type { AvailabilitySweepResult } from "./core/pause-sweep";
export type {
  AppLinkCallContext,
  LinkCallContext,
  LinkCode,
  LinkGrant,
  LinkResult,
  LinkedMerchant,
  MarketplaceAppCredentialsPort,
  MarketplaceAppLinking,
  MarketplaceLinkAttemptDelegate,
  MarketplaceLinking,
} from "./core/linking-port";
export { MARKETPLACE_LINK_CHECK_JOB, ATTEMPT_MINUTES as LINK_ATTEMPT_MINUTES, CHECK_EVERY_SECONDS as LINK_CHECK_EVERY_SECONDS, type AppLinkPendingView } from "./core/app-linking";
export type { LinkFailure, LinkFinished, LinkPendingView, LinkRefusalCode } from "./core/linking";
export type { MarketplaceAuthMode } from "./core/link-store";
export type { MarketplaceDeliveryCodeEngine, VerifyDeliveryCodeInput } from "./core/delivery-code";
export { MARKETPLACE_AFTER_LINK_JOB, AfterLinkRetryError, type AfterLinkJobPayload, type AfterLinkOutcome } from "./core/after-link";
export {
  MARKETPLACE_OPENING_HOURS_JOB,
  OpeningHoursRetryError,
  type MarketplaceOpeningHoursEngine,
  type OpeningHoursAskOutcome,
  type OpeningHoursFailureCode,
  type OpeningHoursJobPayload,
  type OpeningHoursRunOutcome,
  type OpeningHoursState,
  type OpeningHoursView,
  type ReadOpeningHoursResult,
  type SendOpeningHoursResult,
} from "./core/opening-hours";
export { MARKETPLACE_CATEGORIES_JOB, CategorySyncRetryError } from "./core/category-sync";
export type { CategorySyncAskOutcome, CategorySyncFailureCode, CategorySyncJobPayload, CategorySyncRunOutcome } from "./core/category-sync";
export type { CategorySyncState, CategorySyncView, MarketplaceCategorySyncEngine, SyncCategoriesResult } from "./core/category-sync";
export type { CategoryCallContext, CategoryPositionsResult, CategoryUpdateResult, CategoryUpdates } from "./core/category-sync-port";
export type { HostCategory, HostCategoryPlace, ListedCategory, MarketplaceCategoriesPort, MarketplaceCategorySyncDelegate } from "./core/category-sync-port";
export type * from "./core/category-removal-port";
export {
  WEEKDAYS,
  clockOf,
  minutesOf,
  openingShiftsOf,
  sameShifts,
  type MarketplaceOpeningHoursAdapter,
  type MarketplaceOpeningHoursApi,
  type MarketplaceOpeningHoursPort,
  type OpeningInterval,
  type OpeningShift,
  type OpeningWeek,
  type Weekday,
} from "./core/opening-hours-port";
export type {
  MarketplaceMerchantEngine,
  StoreMerchantUnavailable,
  StoreMerchantUnavailableCode,
  StoreMerchantView,
  StorePauseFailure,
  StorePauseOutcome,
  StorePauseProblem,
  StorePauseProblemCode,
  StorePauseRowInput,
  StorePauseView,
  StorePausesResult,
  UpsertStorePausesInput,
  UpsertStorePausesResult,
} from "./core/merchant";
export type {
  MarketplaceMerchantAdapter,
  MarketplaceMerchantApi,
  MerchantDetails,
  MerchantInterruption,
  MerchantInterruptionInput,
  MerchantStatus,
  RemovalOutcome,
} from "./core/merchant-port";
export {
  LOGISTICS_STEPS,
  type DeliveryCodeAnswer,
  type InformLogisticsInput,
  type LogisticsDriver,
  type LogisticsStep,
  type LogisticsVehicle,
  type MarketplaceLogistics,
} from "./core/logistics";
export type {
  MarketplaceShippingEngine,
  MarketplaceShippingModule,
  ShippingAdapter,
  ShippingConnection,
  ShippingEventAnswer,
  ShippingEventDelivery,
  ShippingPorts,
} from "./core/shipping";
