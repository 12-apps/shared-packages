'use client';

import Box from '@mui/material/Box/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import React, { useMemo, useState } from 'react';

import { navigationNameOf, railLookOf, withSettingsDefaults } from './SettingsLayout.defaults';
import { activeItemLabel, filterGroups } from './SettingsLayout.filters';
import { SHELL } from './SettingsLayout.metrics';
import { SettingsRail } from './SettingsLayout.rail';
import { atLeastRail } from './SettingsLayout.styles';
import { SettingsPanel } from './SettingsPanel';
import type { SettingsLayoutProps } from './SettingsLayout.types';

/** Stacked below the rail's breakpoint, two columns at and above it. */
function shellSx(
  breakpoint: SettingsLayoutProps['railBreakpoint'],
  fillHeight: boolean,
  railVariant: SettingsLayoutProps['railVariant'],
): SxProps<Theme> {
  return (theme: Theme) => ({
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'stretch',
    gap: SHELL.gap,
    width: '100%',
    minWidth: 0,
    // Only ever at the wide shape. Narrow, the rail is a disclosure or the page
    // itself, and two independent scrollbars on a phone is a trap rather than a
    // convenience.
    [atLeastRail(theme, breakpoint ?? 'md')]: {
      flexDirection: 'row',
      // A card stands apart from the panel by 32px, as its prototype draws it;
      // the ruled column keeps its 24.
      gap: railVariant === 'card' ? SHELL.wideCardGap : SHELL.wideGap,
      ...(fillHeight ? { height: '100%', minHeight: 0 } : {}),
    },
  });
}

/**
 * A reusable, agnostic Facebook-style settings shell: a searchable left rail of
 * grouped categories/subcategories and a central panel that renders the selected
 * configuration screen (`children`). Navigation is data-driven via `groups`; the
 * host owns routing (pass `linkComponent` + item `href`, or handle `onSelectItem`).
 *
 * ## Two narrow-width shapes
 *
 * `navVariant="switcher"` (the default) folds the rail into a disclosure above
 * the panel. `navVariant="drilldown"` gives the phone shape instead: at the
 * area's index the LIST is the page, and inside a section the panel is the page
 * with a back link and a scrollable strip of sibling sections above it.
 *
 * ## Why the width decision is CSS and not JavaScript
 *
 * Every part that changes between the two shapes does it through a `display`
 * pair keyed on `railBreakpoint`. Nothing here asks a media query in JS and
 * renders one branch.
 *
 * That is not a performance preference. A layout that RENDERS one navigation and
 * not the other can offer the narrow width less than the wide one, and no test
 * or review catches it — the missing control simply is not in the tree to be
 * asserted about. With both forms always mounted, "the narrow width reaches
 * everything the wide one does" holds by construction, and an audit that counts
 * controls per width gets the same answer at both.
 */
export const SettingsLayout: React.FC<SettingsLayoutProps> = (props) => {
  const {
    title,
    groups,
    activeItemId,
    onSelectItem,
    searchPlaceholder,
    defaultQuery,
    emptySearchLabel,
    emptySearchAction,
    linkComponent,
    children,
    testIdPrefix,
    railBreakpoint,
    fillHeight = false,
    navVariant,
    atIndex,
    indexHref,
    backLabel,
    sectionChips,
  } = withSettingsDefaults(props);
  const [query, setQuery] = useState(defaultQuery);
  const [navOpen, setNavOpen] = useState(false);
  const filteredGroups = useMemo(() => filterGroups(groups, query), [groups, query]);
  const activeLabel = useMemo(() => activeItemLabel(groups, activeItemId), [groups, activeItemId]);

  const drilldown = navVariant === 'drilldown';

  return (
    <Box
      data-testid={testIdPrefix}
      data-nav-variant={navVariant}
      data-at-index={atIndex ? 'true' : 'false'}
      sx={shellSx(railBreakpoint, fillHeight, railLookOf(props).railVariant)}
    >
      <SettingsRail
        title={title}
        ariaLabel={navigationNameOf(props)}
        activeLabel={activeLabel}
        navOpen={navOpen}
        onToggleNav={() => setNavOpen((open) => !open)}
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder={searchPlaceholder}
        emptySearchLabel={emptySearchLabel}
        emptySearchAction={emptySearchAction}
        filteredGroups={filteredGroups}
        activeItemId={activeItemId}
        linkComponent={linkComponent}
        onSelectItem={onSelectItem}
        onNavigate={() => setNavOpen(false)}
        testIdPrefix={testIdPrefix}
        variant={navVariant}
        {...railLookOf(props)}
        breakpoint={railBreakpoint}
        atIndex={atIndex}
        fillHeight={fillHeight}
      />

      <SettingsPanel
        inSection={drilldown && !atIndex}
        hideOnNarrow={drilldown && atIndex}
        breakpoint={railBreakpoint}
        indexHref={indexHref}
        sectionTitle={props.sectionTitle}
        sectionDescription={props.sectionDescription}
        backLabel={backLabel}
        ariaLabel={navigationNameOf(props)}
        sectionChips={sectionChips}
        activeItemId={activeItemId}
        linkComponent={linkComponent}
        onSelectItem={onSelectItem}
        testIdPrefix={testIdPrefix}
        fillHeight={fillHeight}
      >
        {children}
      </SettingsPanel>
    </Box>
  );
};

SettingsLayout.displayName = 'SettingsLayout';
