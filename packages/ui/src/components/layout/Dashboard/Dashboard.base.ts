import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `Dashboard` RENDERERS HONOUR: the root, the header, the
 * body, and the breadcrumb, info and export parts. No MUI and no react-native here: this file ships in BOTH declaration
 * outputs. The web adds `className`; the native build adds `style`.
 */
export interface DashboardBaseProps {
  children?: ReactNode;
  /** Initial expanded state of `<Dashboard.Filters>`. Defaults to `true`. */
  defaultFiltersVisible?: boolean;
  /** Count shown as a badge on `<Dashboard.FilterToggle>`. */
  activeFilterCount?: number;
  /** Prefix for every part's test id (`<prefix>-header`, `<prefix>-body`). Defaults to `dashboard`. */
  testIdPrefix?: string;
}

export interface DashboardHeaderBaseProps {
  /** The page's one heading. */
  title: ReactNode;
  /** The row's other parts, after the title. */
  children?: ReactNode;
}

export interface DashboardBodyBaseProps {
  children: ReactNode;
}

/** A single breadcrumb entry for `<Dashboard.Breadcrumb>`. */
export interface DashboardBreadcrumbItem {
  /** Visible label. */
  label: string;
  /** Optional link target; omit for the current (last) crumb. */
  href?: string;
}

/** What `<Dashboard.Breadcrumb>` means on both renderers. */
export interface DashboardBreadcrumbBaseProps {
  /** Ordered crumbs, root first. */
  items: DashboardBreadcrumbItem[];
  /**
   * The trail's landmark name. @default "breadcrumb" — a host passes
   * `UI_LABELS[locale].dashboard.breadcrumb`.
   */
  ariaLabel?: string;
}

/** Props for `<Dashboard.Info>` — an `[i]` popover summarising the page. */
export interface DashboardInfoProps {
  /** Popover heading. REQUIRED — the fallback was the English "About this page". */
  title: ReactNode;
  /** Popover body content. */
  children: ReactNode;
  /** Accessible label for the trigger. REQUIRED — the fallback was the English "Page information". */
  ariaLabel: string;
}

/** A single export format offered by `<Dashboard.Export>`. */
export interface DashboardExportFormat {
  /** Stable id passed back to `onExport`, e.g. `"csv"`. */
  id: string;
  /** Menu item label, e.g. `"CSV (.csv)"`. */
  label: string;
}

/** Props for `<Dashboard.Export>` — the export dropdown. */
export interface DashboardExportProps {
  /** Offered formats. Defaults to CSV, Excel and JSON. */
  formats?: DashboardExportFormat[];
  /** Invoked with the chosen format id. */
  onExport: (formatId: string) => void;
  /**
   * Button label. REQUIRED — the fallback was the English "Export" (FUT-2568).
   */
  label: ReactNode;
  /**
   * Holds the button while what it would export is not read yet: pressed,
   * it would download an empty file (FUT-8315).
   */
  disabled?: boolean;
}
