import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type {
  DashboardBaseProps,
  DashboardBodyBaseProps,
  DashboardBreadcrumbBaseProps,
  DashboardHeaderBaseProps,
} from './Dashboard.base';

export type {
  DashboardBaseProps,
  DashboardBodyBaseProps,
  DashboardBreadcrumbItem,
  DashboardExportFormat,
  DashboardExportProps,
  DashboardHeaderBaseProps,
  DashboardInfoProps,
} from './Dashboard.base';

/** The native `<Dashboard>`: the shared contract, `style` on the root column. */
export interface DashboardProps extends DashboardBaseProps {
  style?: StyleProp<ViewStyle>;
}

/** The native `<Dashboard.Header>`: the title row, `style` on the row. */
export interface DashboardHeaderProps extends DashboardHeaderBaseProps {
  style?: StyleProp<ViewStyle>;
}

/** The native `<Dashboard.Body>`. */
export interface DashboardBodyProps extends DashboardBodyBaseProps {
  style?: StyleProp<ViewStyle>;
}

/** `<Dashboard.Action>`: one control on the header row. */
export interface DashboardActionProps {
  children: ReactNode;
}

/** The native `<Dashboard.Breadcrumb>`: a crumb with an `href` moves through the host's `NavigationProvider`. */
export interface DashboardBreadcrumbProps extends DashboardBreadcrumbBaseProps {
  style?: StyleProp<ViewStyle>;
}
