import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `Dashboard` RENDERERS HONOUR: the root, the header and the
 * body. No MUI and no react-native here: this file ships in BOTH declaration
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
