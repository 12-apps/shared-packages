import * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { wordHere } from '../../../tokens/words-on-fill';
import { DashboardContext, useDashboardContext } from './DashboardContext';
import { DashboardBreadcrumb, DashboardExport, DashboardInfo } from './DashboardParts.native';
import { DASHBOARD_GAP_UNITS, DASHBOARD_HEADER } from './Dashboard.metrics';
import { orderDashboardChildren, type SlottedComponent } from './Dashboard.slots';
import type { DashboardActionProps, DashboardBodyProps, DashboardHeaderProps, DashboardProps } from './Dashboard.types.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';

export { markDashboardSlot } from './Dashboard.slots';
export type { DashboardSlot } from './Dashboard.slots';

/**
 * THE NATIVE `Dashboard`: the root, `Dashboard.Breadcrumb`,
 * `Dashboard.Header`, `Dashboard.Body`, `Dashboard.Info`, `Dashboard.Export`,
 * `Dashboard.Spacer` and `Dashboard.Action`, under the web's test ids
 * (`<prefix>`, `<prefix>-header`, `<prefix>-body`…) and the web's slot order.
 * The filter, settings and action list parts are web-only (see NATIVE-NOTES.md).
 */
export const Dashboard = ({
  children,
  defaultFiltersVisible = true,
  activeFilterCount = 0,
  testIdPrefix = 'dashboard',
  style,
}: DashboardProps): React.JSX.Element => {
  const theme = useUiTheme();
  const [filtersVisible, setFiltersVisible] = React.useState(defaultFiltersVisible);
  const [moreFiltersOpen, setMoreFiltersOpen] = React.useState(false);

  const value = React.useMemo(
    () => ({
      filtersVisible,
      toggleFilters: () => setFiltersVisible((v) => !v),
      moreFiltersOpen,
      toggleMoreFilters: () => setMoreFiltersOpen((v) => !v),
      activeFilterCount,
      testIdPrefix,
    }),
    [filtersVisible, moreFiltersOpen, activeFilterCount, testIdPrefix],
  );
  const ordered = React.useMemo(() => orderDashboardChildren(children), [children]);

  return (
    <DashboardContext.Provider value={value}>
      <View testID={testIdPrefix} style={[{ flexDirection: 'column', gap: theme.spacing(DASHBOARD_GAP_UNITS), width: '100%' }, style]}>
        {ordered}
      </View>
    </DashboardContext.Provider>
  );
};

Dashboard.displayName = 'Dashboard';
(Dashboard as InlineLevel).inlineLevel = false;

const DashboardHeader = ({ title, children, style }: DashboardHeaderProps): React.JSX.Element => {
  const theme = useUiTheme();
  const { testIdPrefix } = useDashboardContext();
  const titleStyle = {
    ...muiTypeStyle(theme, 'h5'),
    fontWeight: DASHBOARD_HEADER.titleWeight,
    color: wordHere(theme, 'primary'),
    marginRight: theme.spacing(DASHBOARD_HEADER.titleEndUnits),
  };
  return (
    <View
      testID={`${testIdPrefix}-header`}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: theme.spacing(DASHBOARD_HEADER.gapUnits),
          minHeight: DASHBOARD_HEADER.minHeight,
        },
        style,
      ]}
    >
      {/* The page's one heading, as the web's `h1`: a string is set in it, any other node is the caller's. */}
      {typeof title === 'string' || typeof title === 'number' ? (
        <RNText role="heading" aria-level={1} style={titleStyle}>
          {title}
        </RNText>
      ) : (
        <View role="heading" aria-level={1}>
          {title}
        </View>
      )}
      {renderTextChildren(children, muiTypeStyle(theme, 'body1'))}
    </View>
  );
};
DashboardHeader.displayName = 'Dashboard.Header';
(DashboardHeader as InlineLevel).inlineLevel = false;
(DashboardHeader as SlottedComponent).dashboardSlot = 'header';

const DashboardBody = ({ children, style }: DashboardBodyProps): React.JSX.Element => {
  const theme = useUiTheme();
  const { testIdPrefix } = useDashboardContext();
  return (
    <View testID={`${testIdPrefix}-body`} style={style}>
      {renderTextChildren(children, muiTypeStyle(theme, 'body1'))}
    </View>
  );
};
DashboardBody.displayName = 'Dashboard.Body';
(DashboardBody as InlineLevel).inlineLevel = false;
(DashboardBody as SlottedComponent).dashboardSlot = 'body';

/** Flexible spacer — everything composed after it is pushed to the end of the row. */
const DashboardSpacer = (): React.JSX.Element => <View aria-hidden style={{ flexGrow: 1 }} />;
DashboardSpacer.displayName = 'Dashboard.Spacer';
(DashboardSpacer as InlineLevel).inlineLevel = false;

/** One control on the header row, laid out as itself. */
const DashboardAction = ({ children }: DashboardActionProps): React.JSX.Element => (
  <View style={{ flexDirection: 'row' }}>{children}</View>
);
DashboardAction.displayName = 'Dashboard.Action';
(DashboardAction as InlineLevel).inlineLevel = byWhatItHolds;

Dashboard.Breadcrumb = DashboardBreadcrumb;
Dashboard.Header = DashboardHeader;
Dashboard.Info = DashboardInfo;
Dashboard.Export = DashboardExport;
Dashboard.Body = DashboardBody;
Dashboard.Spacer = DashboardSpacer;
Dashboard.Action = DashboardAction;
