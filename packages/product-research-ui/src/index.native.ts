/**
 * `@12-apps/product-research-ui` on a phone.
 *
 * The same public names as the web entry, listed here rather than re-exported
 * from it. Every screen is the shared file, drawn by `@12-apps/ui`; what
 * differs is `./platform`, which Metro resolves to its `.native` twin.
 */
export type { ResearchApiClient } from './client';
export { resolveMessages } from './messages';
export { PT_BR_RESEARCH_MESSAGES } from './pt-BR';
export { EN_US_RESEARCH_MESSAGES } from './en-US';
export { RESEARCH_MESSAGES } from './locales';
export type { ResearchMessages } from './messages';
export type {
  CatalogRef,
  ListPagination,
  OfferOutput,
  ResearchQueryInput,
  ResearchRequestView,
  ResearchRunView,
  RunStamp,
  SourceStatView,
  SourceSummary,
} from './types';

export { ResearchForm } from './research-form';
export type { ResearchFormProps } from './research-form';
export { SourceStatusList } from './source-status';
export type { SourceStatusListProps } from './source-status';
export { BestOfferCard } from './best-offer-card';
export type { BestOfferCardProps } from './best-offer-card';
export { OffersTable } from './offers-table';
export type { OffersTableProps } from './offers-table';
export { BestPricesWidget } from './best-prices-widget';
export type { BestPricesWidgetProps } from './best-prices-widget';
export { ResearchHistoryList } from './history-list';
export type { ResearchHistoryListProps } from './history-list';
// The repeat guard, shared with a host that renders its OWN history surface (a
// full history grid) so both offer Repetir on exactly the same rows.
export { isResearchRepeatable, RESEARCH_RUN_STALE_AFTER_MS } from './repeat-guard';
export { ResearchHomeScreen } from './research-home-screen';
export type { ResearchHomeScreenProps } from './research-home-screen';
export { ResearchRunScreen } from './research-run-screen';
export type { ResearchRunScreenProps } from './research-run-screen';
// The two screens as ONE bound surface — the `createWeb*` convention, and
// what `@12-apps/product-research-ui/manifest/web` declares.
export { createWebResearch } from './create-web-research';
export type {
  BoundResearchHomeProps,
  BoundResearchRunProps,
  ResearchSurface,
  ResearchWebConfig,
} from './create-web-research';
export { useResearchRun } from './use-research-run';
export type { ResearchPhase, ResearchRunState, UseResearchRunOptions } from './use-research-run';
// The realtime subscription seam (FUT-439). The wire vocabulary is re-exported
// from the engine so a host adapter needs only this package to decode events.
export { useDisconnectedRunChannel } from './run-channel';
export type {
  ResearchRunChannelInput,
  ResearchRunChannelState,
  ResearchRunWireEvent,
  UseResearchRunChannel,
} from './run-channel';
export { decodeResearchRunWireEvent, RESEARCH_RUN_REALTIME_DOMAIN } from '@12-apps/product-research/run-wire';
