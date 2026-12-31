import type { ElementType, ReactNode } from 'react';
import type {
  DashboardBaseProps,
  DashboardBodyBaseProps,
  DashboardBreadcrumbBaseProps,
  DashboardBreadcrumbItem,
  DashboardHeaderBaseProps,
} from './Dashboard.base';

import type { HeaderActionsProps } from '../../form/HeaderActions';

export type {
  DashboardBreadcrumbItem,
  DashboardExportFormat,
  DashboardExportProps,
  DashboardInfoProps,
} from './Dashboard.base';

/** Props for the root `<Dashboard>` provider/layout. */
export interface DashboardProps extends DashboardBaseProps {
  /** Extra class on the root element. */
  className?: string;
}

/** Props for `<Dashboard.Breadcrumb>`. */
export interface DashboardBreadcrumbProps extends DashboardBreadcrumbBaseProps {
  /** Render function for links, e.g. a Next.js `<Link>`. Defaults to `<a>`. */
  renderLink?: (item: DashboardBreadcrumbItem, children: ReactNode) => ReactNode;
  className?: string;
}

/** Props for `<Dashboard.Header>` — the title row that hosts action parts. */
export interface DashboardHeaderProps extends DashboardHeaderBaseProps {
  className?: string;
}

/** Props for `<Dashboard.FilterToggle>` — the funnel icon. */
export interface DashboardFilterToggleProps {
  /**
   * Accessible label while `<Dashboard.Filters>` is expanded. REQUIRED — the
   * fallback was the English "Hide filters".
   */
  hideLabel: string;
  /**
   * Accessible label while `<Dashboard.Filters>` is collapsed. REQUIRED — the
   * fallback was the English "Show filters".
   */
  showLabel: string;
}

/** Shared props for both modes of `<Dashboard.Settings>`. */
interface DashboardSettingsBaseProps {
  /** Accessible label for the trigger. REQUIRED — the fallback was the English "Settings". */
  ariaLabel: string;
}

/**
 * Dialog mode of `<Dashboard.Settings>` — the gear opens an in-page settings
 * dialog rendering `children`. Mutually exclusive with link mode.
 */
export interface DashboardSettingsDialogProps extends DashboardSettingsBaseProps {
  /** The dialog's close button — a glyph with no visible label. REQUIRED. */
  closeLabel: string;
  /** Dialog title. REQUIRED — the fallback was the English "Settings". */
  title: ReactNode;
  /** Dialog body. */
  children: ReactNode;
  href?: never;
  linkComponent?: never;
}

/**
 * Link mode of `<Dashboard.Settings>` — the gear renders as a link to a settings
 * route (e.g. a page's Configuração section); no dialog is shown. Mutually
 * exclusive with dialog mode, so `title`/`children` are not accepted.
 */
export interface DashboardSettingsLinkProps extends DashboardSettingsBaseProps {
  /** Link mode opens no dialog, so there is no close button to name. */
  closeLabel?: never;
  /** Link target settings route. */
  href: string;
  /**
   * Element type used to render the gear — e.g. a Next.js `<Link>` — so
   * navigation is client-side and the whole gear is one interactive element.
   * Defaults to a plain `<a>`.
   */
  linkComponent?: ElementType;
  title?: never;
  children?: never;
}

/**
 * Props for `<Dashboard.Settings>` — the gear icon. A discriminated union of two
 * mutually exclusive modes: dialog mode (`children`, no `href`) opens an in-page
 * settings dialog; link mode (`href`) renders the gear as a link to a settings
 * route with no dialog. The compiler rejects mixing the two (e.g. an empty
 * `<Dashboard.Settings />` with neither `children` nor `href`).
 */
export type DashboardSettingsProps =
  | DashboardSettingsDialogProps
  | DashboardSettingsLinkProps;

/** Props for `<Dashboard.Action>` — a slot for a primary/secondary button. */
export interface DashboardActionProps {
  children: ReactNode;
}

/**
 * Props for `<Dashboard.Actions>` — the header's actions DECLARED, rather than
 * composed one `<Dashboard.Action>` at a time.
 *
 * `testIdPrefix` is not among them: the Dashboard already has one, from its
 * root, and letting the part carry a second would give one page two answers to
 * "what is this header called".
 */
export type DashboardActionsProps = Omit<HeaderActionsProps, 'testIdPrefix'>;

/** Props for `<Dashboard.Filters>` — the collapsible search/filter region. */
export interface DashboardFiltersProps {
  /** Filter controls (search input, pills, `<Dashboard.MoreFilters>`, …). */
  children: ReactNode;
  className?: string;
}

/** Props for `<Dashboard.MoreFilters>` — the advanced, expandable panel. */
export interface DashboardMoreFiltersProps {
  /** Advanced controls, e.g. numeric min/max ranges or date pickers. */
  children: ReactNode;
  /** Toggle label. Defaults to `"More filters"`. */
  label?: ReactNode;
}

/** Props for `<Dashboard.Body>` — the main content area below the header. */
export interface DashboardBodyProps extends DashboardBodyBaseProps {
  className?: string;
}
