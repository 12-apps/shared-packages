'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SearchIcon from '@mui/icons-material/Search';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import TextField from '@mui/material/TextField/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import Typography from '@mui/material/Typography/index.js';
import React from 'react';

import { SettingsRailGroup, type RailShape } from './SettingsLayout.items';
import { RAIL, TOGGLE } from './SettingsLayout.metrics';
import { atLeastRail, displayAcrossRail, railCardWidth, railWidth, TOUCH_TARGET } from './SettingsLayout.styles';
import { backOnPage } from '../../../tokens/page-around';
import { rem, sxRem } from '../../../tokens/relative';
import type {
  SettingsEmptySearchAction,
  SettingsLayoutProps,
  SettingsNavGroup,
  SettingsRailBreakpoint,
  SettingsRailVariant,
} from './SettingsLayout.types';

interface RailToggleProps {
  title?: React.ReactNode;
  /** The navigation's accessible name, resolved by the layout from `title`. */
  ariaLabel: string;
  activeLabel?: string;
  open: boolean;
  onToggle: () => void;
  breakpoint: SettingsRailBreakpoint;
  testIdPrefix: string;
}

/**
 * `switcher`-only collapse control: shows the current section (a compact
 * switcher) so the panel content stays at the top of the screen. Hidden once the
 * rail has its own column.
 */
function SettingsRailToggle({
  title,
  ariaLabel,
  activeLabel,
  open,
  onToggle,
  breakpoint,
  testIdPrefix,
}: RailToggleProps): React.JSX.Element {
  return (
    <Box
      component="button"
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={ariaLabel}
      data-testid={`${testIdPrefix}-toggle`}
      sx={(theme) => ({
        ...displayAcrossRail(theme, breakpoint, 'flex', 'none'),
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: TOGGLE.gap,
        width: '100%',
        minHeight: rem(theme, TOUCH_TARGET),
        px: TOGGLE.paddingX,
        py: TOGGLE.paddingY,
        mb: 1,
        textAlign: 'left',
        cursor: 'pointer',
        color: 'text.primary',
        background: 'transparent',
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: TOGGLE.radius,
      })}
    >
      <Box sx={{ minWidth: 0 }}>
        {title ? (
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
            {title}
          </Typography>
        ) : null}
        <Typography variant="body2" noWrap sx={{ fontWeight: TOGGLE.weight }}>
          {activeLabel ?? ''}
        </Typography>
      </Box>
      <ExpandMoreIcon
        fontSize="small"
        sx={{
          flex: '0 0 auto',
          color: 'text.secondary',
          transition: 'transform 150ms ease',
          transform: open ? 'rotate(180deg)' : 'none',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      />
    </Box>
  );
}

/** The empty-search state, with the way out of it rendered inside. */
function SettingsSearchEmpty({
  label,
  action,
  onClear,
  testIdPrefix,
}: {
  label: React.ReactNode;
  action?: SettingsEmptySearchAction;
  onClear: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  return (
    <Box data-testid={`${testIdPrefix}-empty`} sx={{ px: 1, py: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      {action ? (
        <Button
          size="small"
          variant="outlined"
          onClick={() => {
            onClear();
            action.onClear?.();
          }}
          data-testid={`${testIdPrefix}-empty-action`}
          sx={{ mt: 1.5, minHeight: sxRem(TOUCH_TARGET) }}
        >
          {action.label}
        </Button>
      ) : null}
    </Box>
  );
}

export interface RailBodyProps extends RailShape {
  navOpen: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  emptySearchLabel: React.ReactNode;
  emptySearchAction?: SettingsEmptySearchAction;
  filteredGroups: SettingsNavGroup[];
  activeItemId?: string;
  linkComponent?: SettingsLayoutProps['linkComponent'];
  onSelectItem?: (id: string) => void;
  onNavigate?: () => void;
  testIdPrefix: string;
  /** Whether the search field is drawn (`SettingsLayoutProps.searchable`). */
  searchable: boolean;
}

/** The rail's search field. */
function RailSearch({
  query,
  onQueryChange,
  searchPlaceholder,
  testIdPrefix,
}: Pick<RailBodyProps, 'query' | 'onQueryChange' | 'searchPlaceholder' | 'testIdPrefix'>): React.JSX.Element {
  return (
    <TextField
      value={query}
      onChange={(event) => onQueryChange(event.target.value)}
      placeholder={searchPlaceholder}
      size="small"
      fullWidth
      aria-label={searchPlaceholder}
      data-testid={`${testIdPrefix}-search`}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          </InputAdornment>
        ),
      }}
      sx={{ mb: 2 }}
    />
  );
}

/** The rail body: the search field when the area has one, then the groups. */
function SettingsRailBody({
  navOpen,
  query,
  onQueryChange,
  searchPlaceholder,
  emptySearchLabel,
  emptySearchAction,
  filteredGroups,
  activeItemId,
  linkComponent,
  onSelectItem,
  onNavigate,
  testIdPrefix,
  searchable,
  ...shape
}: RailBodyProps): React.JSX.Element {
  // `drilldown` has no disclosure to be closed behind: below the breakpoint the
  // body is the page, above it the rail. Only `switcher` hides it.
  const hidden = navOpen ? 'block' : 'none';
  return (
    <Box
      data-testid={`${testIdPrefix}-rail-body`}
      sx={(theme) =>
        shape.variant === 'drilldown'
          ? { display: 'block' }
          : displayAcrossRail(theme, shape.breakpoint, hidden, 'block')
      }
    >
      {searchable ? (
        <RailSearch
          query={query}
          onQueryChange={onQueryChange}
          searchPlaceholder={searchPlaceholder}
          testIdPrefix={testIdPrefix}
        />
      ) : null}
      {filteredGroups.length === 0 ? (
        <SettingsSearchEmpty
          label={emptySearchLabel}
          action={emptySearchAction}
          onClear={() => onQueryChange('')}
          testIdPrefix={testIdPrefix}
        />
      ) : (
        filteredGroups.map((group) => (
          <SettingsRailGroup
            key={group.id}
            group={group}
            activeItemId={activeItemId}
            linkComponent={linkComponent}
            onSelectItem={onSelectItem}
            onNavigate={onNavigate}
            testIdPrefix={testIdPrefix}
            {...shape}
          />
        ))
      )}
    </Box>
  );
}

/** Props for {@link SettingsRail}: the rail body's inputs plus the mobile chrome. */
export type SettingsRailProps = RailBodyProps & {
  title?: React.ReactNode;
  /** The navigation's accessible name, resolved by the layout from `title`. */
  ariaLabel: string;
  activeLabel?: string;
  onToggleNav: () => void;
  /** Scroll inside the rail rather than with the page. See `fillHeight`. */
  fillHeight?: boolean;
  /** How the rail's own column is drawn. See `SettingsLayoutProps.railVariant`. */
  railVariant?: SettingsRailVariant;
};

/** Inside a filled `Box`, the words on the card's own paper: the page's inks, from the width that draws the card. */
function cardInks(theme: Theme): Record<string, unknown> {
  const page = backOnPage(theme);
  if (page === theme) return {};
  const { primary, secondary, disabled } = page.palette.text;
  return {
    color: primary,
    '& .MuiInputBase-root, & li:not(.Mui-selected), & .MuiListItemButton-root:not(.Mui-selected)': { color: primary },
    '& .MuiInputAdornment-root svg, & [data-rail-heading], & .MuiTypography-body2': { color: secondary },
    '& [data-rail-heading] + p': { color: disabled },
  };
}

/** The rail's own column, as the variant draws it: ruled off, or a card. */
function railColumnSx(theme: Theme, railVariant: SettingsRailVariant): Record<string, unknown> {
  if (railVariant === 'card') {
    const width = railCardWidth(theme);
    return {
      flex: `0 0 ${width}`,
      width,
      alignSelf: 'flex-start',
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: sxRem(RAIL.cardRadius),
      bgcolor: 'background.paper',
      ...cardInks(theme),
      px: sxRem(RAIL.cardPaddingX),
      py: sxRem(RAIL.cardPaddingY),
    };
  }
  const width = railWidth(theme);
  return { flex: `0 0 ${width}`, width, borderRight: `1px solid ${theme.palette.divider}`, pr: sxRem(RAIL.paddingEnd) };
}

/** The navigation column: title, the `switcher`'s disclosure, and the body. */
export function SettingsRail({
  title,
  ariaLabel,
  activeLabel,
  navOpen,
  onToggleNav,
  testIdPrefix,
  fillHeight = false,
  railVariant = 'divided',
  ...bodyProps
}: SettingsRailProps): React.JSX.Element {
  const { variant, breakpoint, atIndex } = bodyProps;
  // In `drilldown` the rail is the index's list below the breakpoint and the
  // left column above it — so inside a section it steps aside for the chip
  // strip. It is `display: none`, never unmounted: the two navigation forms
  // both stay in the DOM at every width, which is what makes "the narrow width
  // offers what the wide one offers" true by construction instead of by review.
  const hiddenWhileInSection = variant === 'drilldown' && !atIndex;

  return (
    <Box
      component="nav"
      aria-label={ariaLabel}
      data-testid={`${testIdPrefix}-rail`}
      data-rail-variant={railVariant}
      sx={(theme) => ({
        display: hiddenWhileInSection ? 'none' : 'block',
        flex: '0 0 auto',
        width: '100%',
        [atLeastRail(theme, breakpoint)]: {
          display: 'block',
          ...railColumnSx(theme, railVariant),
          // Its own scrollbar, so a settings area with twenty categories does
          // not make the thing you NAVIGATE with scroll away while you read the
          // panel. `minHeight: 0` is the load-bearing half: without it a flex
          // child refuses to shrink below its content and `overflow` never
          // engages.
          ...(fillHeight
            ? { height: '100%', minHeight: 0, overflowY: 'auto' as const, overscrollBehavior: 'contain' as const }
            : {}),
        },
      })}
    >
      {title ? (
        <Typography
          variant="h6"
          data-testid={`${testIdPrefix}-title`}
          sx={(theme) => ({
            ...(variant === 'drilldown'
              ? { display: 'block' }
              : displayAcrossRail(theme, breakpoint, 'none', 'block')),
            fontWeight: 700,
            mb: 1.5,
          })}
        >
          {title}
        </Typography>
      ) : null}
      {variant === 'switcher' ? (
        <SettingsRailToggle
          title={title}
          ariaLabel={ariaLabel}
          activeLabel={activeLabel}
          open={navOpen}
          onToggle={onToggleNav}
          breakpoint={breakpoint}
          testIdPrefix={testIdPrefix}
        />
      ) : null}
      <SettingsRailBody
        navOpen={navOpen}
        testIdPrefix={testIdPrefix}
        card={railVariant === 'card'}
        {...bodyProps}
      />
    </Box>
  );
}
