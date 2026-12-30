/**
 * The archive and close screens for a device: what `index.ts` gives a browser,
 * under the same names. The two entries differ in the platform file the screens
 * resolve (`./platform`), so this one never reads the web's.
 *
 * A device has no address of its own: a host that wants the read-only toast to
 * offer the way to the close page gives `currentPath` in its config.
 */
export {
  createClosingScreens,
  createPlatformArchive,
  validateClosingScreens,
  validatePlatformArchive,
} from './screens';
export type { TenantClosingScreensConfig, TenantLifecycleCopyConfig, TenantLifecycleStatuses, TenantPlatformArchiveConfig } from './config';
export {
  TENANT_LIFECYCLE_SCREENS_COPY_SHAPE,
  type TenantArchivedFacts,
  type TenantEmphasis,
  type TenantLifecycleCopy,
  type TenantLifecycleScreensKeys,
} from './copy';
export { nameMatches } from './close-dialog';
export type { ClosePageProps } from './close-page';
export type { ClosingBannerProps } from './banner';
export type { TenantGoneScreenProps } from './gone-screen';
export type { ArchivePanelProps } from './archive-panel';
export type { ArchiveCardProps } from './archive-card';
export type { RefusalReaders, TenantClosingRefusal, TenantRefusalConfig } from './refusals';
export type {
  TenantCloseAnswer,
  TenantClosePageFrame,
  TenantClosingBlocker,
  TenantClosingHooks,
  TenantClosingState,
  TenantClosingView,
  TenantErrorAnswer,
  TenantLifecyclePin,
  TenantLink,
  TenantMutation,
  TenantOverlay,
  TenantPinFields,
  TenantQuery,
  TenantToast,
  TenantToastAction,
  TenantUndoNote,
} from './types';
