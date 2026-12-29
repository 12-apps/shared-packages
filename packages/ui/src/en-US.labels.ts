/**
 * The en-US labels pack — and, unlike the other en-US packs, the components'
 * own fallback: each `labels` prop is optional, and this is what a host that
 * passes nothing has always rendered, kept word for word (including the
 * lower-case `close`/`loading` names tests already query by).
 */
import { EN_US_ALERT_DIALOG_LABELS } from './copy/en-US.alert-dialog';
import { EN_US_ANIMATED_ICON_LABELS } from './copy/en-US.animated-icon';
import { EN_US_APP_HEADER_LABELS } from './copy/en-US.app-header';
import { EN_US_AVATAR_LABELS } from './copy/en-US.avatar';
import { EN_US_BREADCRUMBS_LABELS } from './copy/en-US.breadcrumbs';
import { EN_US_CALENDAR_LABELS } from './copy/en-US.calendar';
import { EN_US_CARD_GRID_LABELS } from './copy/en-US.card-grid';
import { EN_US_CODE_LABELS } from './copy/en-US.code';
import { EN_US_COLUMNS_MENU_LABELS } from './copy/en-US.columns-menu';
import { EN_US_COMMAND_LABELS } from './copy/en-US.command';
import { EN_US_COMMON_LABELS } from './copy/en-US.common';
import { EN_US_CONTENT_TOOLBAR_LABELS } from './copy/en-US.content-toolbar';
import { EN_US_DASHBOARD_LABELS } from './copy/en-US.dashboard';
import { EN_US_DATE_RANGE_PICKER_LABELS } from './copy/en-US.date-range-picker';
import { EN_US_DRAWER_LABELS } from './copy/en-US.drawer';
import { EN_US_EMPTY_STATE_LABELS } from './copy/en-US.empty-state';
import { EN_US_ERROR_STATE_LABELS } from './copy/en-US.error-state';
import { EN_US_FORM_ERROR_SNACKBAR_LABELS } from './copy/en-US.form-error-snackbar';
import { EN_US_INFINITE_SCROLL_LABELS } from './copy/en-US.infinite-scroll';
import { EN_US_LAZY_IMAGE_LABELS } from './copy/en-US.lazy-image';
import { EN_US_LOADING_STATE_LABELS } from './copy/en-US.loading-state';
import { EN_US_NAVIGATION_MENU_LABELS } from './copy/en-US.navigation-menu';
import { EN_US_RICH_TEXT_EDITOR_LABELS } from './copy/en-US.rich-text-editor';
import { EN_US_SETTINGS_LAYOUT_LABELS } from './copy/en-US.settings-layout';
import { EN_US_SOCIAL_LOGIN_LABELS } from './copy/en-US.social-login';
import { EN_US_SONNER_LABELS } from './copy/en-US.sonner';
import { EN_US_STACKED_MODAL_LABELS } from './copy/en-US.stacked-modal';
import { EN_US_STEPPER_LABELS } from './copy/en-US.stepper';
import { EN_US_TABLE_LABELS } from './copy/en-US.table';
import { EN_US_TABLE_FILTER_LABELS } from './copy/en-US.table-filter';
import { EN_US_TIMELINE_LABELS } from './copy/en-US.timeline';
import { EN_US_WORKFLOW_STEP_LABELS } from './copy/en-US.workflow-step';
import type { UiLabels } from './copy/labels';

export const EN_US_UI_LABELS: UiLabels = {
  common: EN_US_COMMON_LABELS,
  stepper: EN_US_STEPPER_LABELS,
  timeline: EN_US_TIMELINE_LABELS,
  lazyImage: EN_US_LAZY_IMAGE_LABELS,
  sonner: EN_US_SONNER_LABELS,
  richTextEditor: EN_US_RICH_TEXT_EDITOR_LABELS,
  table: EN_US_TABLE_LABELS,
  code: EN_US_CODE_LABELS,
  contentToolbar: EN_US_CONTENT_TOOLBAR_LABELS,
  dashboard: EN_US_DASHBOARD_LABELS,
  navigationMenu: EN_US_NAVIGATION_MENU_LABELS,
  workflowStep: EN_US_WORKFLOW_STEP_LABELS,
  alertDialog: EN_US_ALERT_DIALOG_LABELS,
  avatar: EN_US_AVATAR_LABELS,
  emptyState: EN_US_EMPTY_STATE_LABELS,
  errorState: EN_US_ERROR_STATE_LABELS,
  loadingState: EN_US_LOADING_STATE_LABELS,
  stackedModal: EN_US_STACKED_MODAL_LABELS,
  command: EN_US_COMMAND_LABELS,
  formErrorSnackbar: EN_US_FORM_ERROR_SNACKBAR_LABELS,
  columnsMenu: EN_US_COLUMNS_MENU_LABELS,
  drawer: EN_US_DRAWER_LABELS,
  settingsLayout: EN_US_SETTINGS_LAYOUT_LABELS,
  tableFilter: EN_US_TABLE_FILTER_LABELS,
  appHeader: EN_US_APP_HEADER_LABELS,
  breadcrumbs: EN_US_BREADCRUMBS_LABELS,
  animatedIcon: EN_US_ANIMATED_ICON_LABELS,
  infiniteScroll: EN_US_INFINITE_SCROLL_LABELS,
  socialLogin: EN_US_SOCIAL_LOGIN_LABELS,
  dateRangePicker: EN_US_DATE_RANGE_PICKER_LABELS,
  calendar: EN_US_CALENDAR_LABELS,
  cardGrid: EN_US_CARD_GRID_LABELS,
};
