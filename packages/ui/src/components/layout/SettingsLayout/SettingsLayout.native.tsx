import * as React from 'react';
import { View } from 'react-native';

import { navigationNameOf, railLookOf, withSettingsDefaults } from './SettingsLayout.defaults';
import { activeItemLabel, filterGroups } from './SettingsLayout.filters';
import { SettingsRail } from './SettingsLayout.rail.native';
import { useSettingsShape } from './SettingsLayout.shape.native';
import { shellStyle } from './SettingsLayout.shell.native';
import type { SettingsLayoutProps } from './SettingsLayout.types.native';
import { SettingsPanel } from './SettingsPanel.native';
import { useSettingsFocus } from './useSettingsFocus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native settings shell: a searchable rail of grouped sections, and a panel
 * holding the open one (`children`). The web mounts every form of the
 * navigation and lets CSS show one; native has no media query, so it draws the
 * one the window's width calls for. The panel alone is always mounted, so a
 * rotation keeps what the open screen holds. A row with an `href`, and the way
 * back, need a `NavigationProvider`.
 */
export function SettingsLayout(props: SettingsLayoutProps): React.JSX.Element {
  const {
    title,
    groups,
    activeItemId,
    onSelectItem,
    searchPlaceholder,
    defaultQuery,
    emptySearchLabel,
    emptySearchAction,
    children,
    testIdPrefix,
    railBreakpoint,
    fillHeight = false,
    navVariant,
    atIndex,
    indexHref,
    backLabel,
    sectionTitle,
    sectionDescription,
    sectionChips,
  } = withSettingsDefaults(props);
  const theme = useUiTheme();
  const look = railLookOf(props);
  const ariaLabel = navigationNameOf(props);
  const shape = useSettingsShape(railBreakpoint, navVariant, atIndex);
  const itemIds = groups.flatMap(({ items }) => items.map(({ id }) => id));
  const { parts, rowPressed } = useSettingsFocus(shape, itemIds, activeItemId);
  const [query, setQuery] = React.useState(defaultQuery);
  const [navOpen, setNavOpen] = React.useState(false);
  const filteredGroups = React.useMemo(() => filterGroups(groups, query), [groups, query]);
  const shared = { shape, activeItemId, onSelectItem, testIdPrefix, ariaLabel, parts, fill: fillHeight };

  return (
    <View
      ref={parts.shell}
      testID={testIdPrefix}
      {...webData({ navVariant, atIndex: `${atIndex}` })}
      style={shellStyle(theme, shape.wide, fillHeight, look.railVariant)}
    >
      {shape.section ? null : (
        <SettingsRail
          {...shared}
          {...look}
          title={title}
          activeLabel={activeItemLabel(groups, activeItemId)}
          navOpen={navOpen}
          onToggleNav={() => setNavOpen((open) => !open)}
          onNavigate={(id) => {
            rowPressed(id);
            setNavOpen(false);
          }}
          query={query}
          onQueryChange={setQuery}
          searchPlaceholder={searchPlaceholder}
          emptySearchLabel={emptySearchLabel}
          emptySearchAction={emptySearchAction}
          filteredGroups={filteredGroups}
        />
      )}
      <SettingsPanel
        {...shared}
        indexHref={indexHref}
        backLabel={backLabel}
        sectionTitle={sectionTitle}
        sectionDescription={sectionDescription}
        sectionChips={sectionChips}
      >
        {children}
      </SettingsPanel>
    </View>
  );
}

SettingsLayout.displayName = 'SettingsLayout';
(SettingsLayout as InlineLevel).inlineLevel = false;
