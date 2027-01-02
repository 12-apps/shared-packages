/**
 * `@12-apps/notifications/attention/react` on a device: the same button, dock, tab, list and settings, drawn by the
 * native pieces of `@12-apps/ui`, with the sound, the vibration and the kept settings of a phone.
 *
 * There is no `unlockAttentionAudio`: a phone has no autoplay rule, so nothing waits for a first tap.
 */
export { AttentionHost, type AttentionHostProps } from './attention-host';
export { attentionView, defineAttentionViews, type AttentionKindView, type AttentionViews } from './views';
export { AttentionOthersList, type AttentionOthersListProps } from './attention-others-list';
export {
  AttentionButton,
  AttentionOthersButton,
  severityFill,
  severityInk,
  type AttentionButtonProps,
  type AttentionOthersButtonProps,
} from './attention-button';
export { AttentionDock, type AttentionDockProps, type AttentionDockRest } from './attention-dock';
export {
  AttentionCollapseButton,
  AttentionEmptyNote,
  type AttentionCollapseButtonProps,
  type AttentionCollapsedMessages,
} from './attention-collapsible';
export { AttentionTab, type AttentionTabProps } from './attention-tab';
export {
  AttentionPreferencesPanel,
  type AttentionPreferencesPanelProps,
  type AttentionPushState,
} from './attention-preferences';
export { AttentionQuickSettings, type AttentionQuickSettingsProps } from './attention-quick-settings';
export {
  canVibrate,
  playAttentionSound,
  useAttentionAlerts,
  useCanVibrate,
  vibrateFor,
  type AttentionSounds,
} from './alerts';
export {
  createAttentionPreferences,
  useAttentionPreferences,
  type AttentionDockPosition,
  type AttentionPreferences,
  type AttentionPreferencesStore,
} from './preferences';
export type { AttentionMessages, AttentionPreferencesMessages } from './messages';
