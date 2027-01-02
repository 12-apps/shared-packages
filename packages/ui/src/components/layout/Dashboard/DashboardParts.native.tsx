import * as React from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { triggerMark } from './Dashboard.ink';
import { useDashboardContext } from './DashboardContext';
import { DASHBOARD_INFO } from './Dashboard.metrics';
import type { SlottedComponent } from './Dashboard.slots';
import type {
  DashboardBreadcrumbProps,
  DashboardExportFormat,
  DashboardExportProps,
  DashboardInfoProps,
} from './Dashboard.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import FileDownloadOutlined from '../../../icons/glyphs/FileDownloadOutlined';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { tapReach } from '../../../platform/tap-reach';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { backOnPage } from '../../../tokens/page-around';
import { markHere, mutedHere, statedMark } from '../../../tokens/words-on-fill';
import { Popover } from '../../data-display/Popover/Popover.native';
import { HeaderButton } from '../../form/HeaderButton/HeaderButton.native';
import { CurrentCrumbInk } from '../../navigation/Breadcrumbs/Breadcrumbs.current.native';
import { Breadcrumbs } from '../../navigation/Breadcrumbs/Breadcrumbs.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';

/** The trail is never collapsed, as the web's is not, so nothing draws or says these. */
const NO_MENU = { showMore: '', moreItems: '' };

/** The way back, above the header. A name longer than the row takes another line. */
export const DashboardBreadcrumb = ({
  items,
  ariaLabel = EN_US_UI_LABELS.dashboard.breadcrumb,
  style,
}: DashboardBreadcrumbProps): React.JSX.Element => {
  const theme = useUiTheme();
  const { testIdPrefix } = useDashboardContext();
  return (
    <CurrentCrumbInk.Provider value={theme.palette.text.primary}>
      <Breadcrumbs
        items={items}
        ariaLabel={ariaLabel}
        copy={NO_MENU}
        size="sm"
        separatorType="arrow"
        showHomeIcon={false}
        maxItems={items.length}
        mobileMaxItems={items.length}
        dataTestId={`${testIdPrefix}-breadcrumb`}
        style={[{ paddingHorizontal: 0, paddingVertical: 0 }, style]}
      />
    </CurrentCrumbInk.Provider>
  );
};
DashboardBreadcrumb.displayName = 'Dashboard.Breadcrumb';
(DashboardBreadcrumb as InlineLevel).inlineLevel = false;
(DashboardBreadcrumb as SlottedComponent).dashboardSlot = 'breadcrumb';

/** The `[i]`: a press opens the page's summary under it. */
export const DashboardInfo = ({ title, children, ariaLabel }: DashboardInfoProps): React.JSX.Element => {
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const { testIdPrefix } = useDashboardContext();
  const [trigger, setTrigger] = React.useState<View | null>(null);
  const [open, setOpen] = React.useState(false);
  const { focused, handlers } = useFocusRing();
  const { icon, pad, tap, paper, paperShare, padX, padY, headGap, titleWeight, bodySize } = DASHBOARD_INFO;
  const inset = { paddingHorizontal: theme.spacing(padX), paddingVertical: theme.spacing(padY) };
  // The summary opens on a paper of its own, whatever the trigger stands on.
  const page = backOnPage(theme);
  return (
    <>
      <Pressable
        ref={setTrigger}
        role="button"
        aria-label={ariaLabel}
        {...webAria({ 'aria-haspopup': 'dialog' })}
        testID={`${testIdPrefix}-info-trigger`}
        hitSlop={tapReach(icon + 2 * pad, tap)}
        onPress={() => setOpen(true)}
        {...handlers}
        style={({ pressed }) => ({
          padding: pad,
          borderRadius: theme.radius.full,
          backgroundColor: pressed ? theme.palette.action.hover : 'transparent',
          outlineStyle: 'solid',
          outlineWidth: focused ? 2 : 0,
          outlineColor: markHere(theme, theme.palette.primary),
        })}
      >
        <Icon name="InfoOutlined" size={icon} color={triggerMark(theme, (over) => statedMark(theme, theme.palette.text.secondary, over), theme.palette.action.hover)} />
      </Pressable>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorEl={trigger}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        aria-label={ariaLabel}
        maxWidth={paper}
        dataTestId={`${testIdPrefix}-info-popover`}
      >
        <View style={{ width: Math.min(paper, width * paperShare) }}>
          <View
            style={{
              ...inset,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing(headGap),
              borderBottomWidth: 1,
              borderBottomColor: page.palette.divider,
            }}
          >
            <Icon name="InfoOutlined" size={icon} color={page.palette.text.secondary} />
            <View style={{ flexShrink: 1 }}>
              {renderTextChildren(title, { ...muiTypeStyle(theme, 'body1'), fontWeight: titleWeight, color: page.palette.text.primary })}
            </View>
          </View>
          <View style={inset}>
            {renderTextChildren(children, { ...muiTypeStyle(theme, 'body1', bodySize), color: mutedHere(page) })}
          </View>
        </View>
      </Popover>
    </>
  );
};
DashboardInfo.displayName = 'Dashboard.Info';
(DashboardInfo as InlineLevel).inlineLevel = true;

const DEFAULT_EXPORT_FORMATS: DashboardExportFormat[] = [
  { id: 'csv', label: 'CSV (.csv)' },
  { id: 'xlsx', label: 'Excel (.xlsx)' },
  { id: 'json', label: 'JSON (.json)' },
];

/** The export button and its menu of formats. */
export const DashboardExport = ({
  formats = DEFAULT_EXPORT_FORMATS,
  onExport,
  label,
  disabled = false,
}: DashboardExportProps): React.JSX.Element => {
  const { testIdPrefix } = useDashboardContext();
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownMenu
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      dataTestId={`${testIdPrefix}-export-menu`}
      items={formats.map(({ id, label: name }) => ({
        id,
        label: name,
        onClick: () => onExport(id),
        dataTestId: `${testIdPrefix}-export-${id}`,
      }))}
      trigger={
        <HeaderButton
          variant="outlined"
          color="inherit"
          text={label}
          icon={<Icon glyph={FileDownloadOutlined} size="sm" />}
          endIcon={<Icon name="ExpandMore" size="sm" />}
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          dataTestId={`${testIdPrefix}-export-trigger`}
        />
      }
    />
  );
};
DashboardExport.displayName = 'Dashboard.Export';
(DashboardExport as InlineLevel).inlineLevel = true;
