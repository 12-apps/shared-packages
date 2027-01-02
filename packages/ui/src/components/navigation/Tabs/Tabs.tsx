import Close from '@mui/icons-material/Close';
import Badge from '@mui/material/Badge/index.js';
import Box from '@mui/material/Box/index.js';
import Divider from '@mui/material/Divider/index.js';
import MuiTab from '@mui/material/Tab/index.js';
import MuiTabs from '@mui/material/Tabs/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { CustomTabPanel } from './TabsPanel';
import {
  COUNT_PILL,
  DISABLED_STRIP_OPACITY,
  drawsPanels,
  PANELS_GAP,
  TAB_BADGE,
  TAB_CLOSE,
  TAB_LABEL_GAP,
} from './Tabs.metrics';
import { alarmLook, closeLook, closeRing, countOnTab, indicatorPaint, isSolid, type TabPlace, type TabUnder } from './Tabs.inks';
import { withWord } from '../quiet-and-lit';
import { tabsRootStyles, tabStyles } from './Tabs.styles';
import type { TabsVariant } from './Tabs.base';
import type { TabCount, TabItem, TabsProps } from './Tabs.types';
import { OnPage } from '../../../platform/on-page';
import { rem, sxRem } from '../../../tokens/relative';

const StyledTabs = styled(MuiTabs, {
  shouldForwardProp: (prop) => !['customVariant', 'size', 'density', 'showDividers', 'sticky'].includes(prop as string) })<{ customVariant?: TabsProps['variant']; size?: string; density?: string; showDividers?: boolean; sticky?: boolean }>(
  ({ theme, customVariant, size, density, showDividers }) => ({
    ...tabsRootStyles({ theme, customVariant, size, density, showDividers }) }),
);

/** A tab of the strip. MUI's `Tabs` hands each of its children `selected` and `textColor`. */
const StyledTab = styled(MuiTab, { shouldForwardProp: (prop) => prop !== 'customVariant' })<{ customVariant: TabsVariant; selected?: boolean; textColor?: string }>(
  ({ theme, customVariant, selected = false, disabled, textColor }) => ({
    ...tabStyles(theme, { variant: customVariant, selected, off: disabled, textColor: textColor === 'secondary' ? 'secondary' : 'primary' }) }),
);

/** Which tab a part is drawn in: it is the tab's ground the part reads on. */
const placed = { shouldForwardProp: (prop: string) => !['place', 'tone', 'picked'].includes(prop) };

/** The tab a part lies on at rest, and under a pointer, which lays nothing on a plain one. */
const atRest = (place: TabPlace): TabUnder => ({ ...place, hot: false });
const atHover = (place: TabPlace): TabUnder => ({ ...place, hot: place.variant !== 'default' });
/** Under `:where()`, which weighs nothing (with no `*` the style engine joins it to the part itself): a part's ink in a hovered tab is as easy to set as its ink at rest. */
const TAB_HOVER = '*:where(.MuiTab-root:hover) &';

const CloseButton = styled(Box, placed)<{ place: TabPlace }>(({ theme, place }) => {
  const { action, text } = theme.palette;
  const { rest } = closeLook(theme, theme.palette.error, atRest(place));
  const { rest: still, hot } = closeLook(theme, theme.palette.error, atHover(place));
  // On the selected pill a glyph is in the pill's word ink, so it follows the word.
  const glyph = (own: string, held: string): string => (isSolid(place) ? 'currentColor' : withWord(theme, own, held));
  return {
    marginLeft: theme.spacing(TAB_CLOSE.ml),
    padding: theme.spacing(TAB_CLOSE.p),
    width: rem(theme, TAB_CLOSE.size),
    height: rem(theme, TAB_CLOSE.size),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    borderRadius: '50%',
    color: glyph(action.active, rest.ink),
    '&:where(:focus-visible)': { outlineColor: glyph(text.primary, closeRing(theme, atRest(place))) },
    [TAB_HOVER]: { color: glyph(action.active, still.ink) },
    '&:hover': {
      backgroundColor: hot.ground,
      color: hot.ink === still.ink ? glyph(action.active, hot.ink) : hot.ink } };
});

const BadgeWrapper = styled(Badge)(({ theme }) => {
  const { ground, ink } = alarmLook(theme, theme.palette.error);
  return {
    '& .MuiBadge-badge': {
      right: rem(theme, TAB_BADGE.right),
      top: rem(theme, TAB_BADGE.top),
      fontSize: rem(theme, TAB_BADGE.fontSize),
      minWidth: rem(theme, TAB_BADGE.size),
      height: rem(theme, TAB_BADGE.size),
      padding: 0 },
    '& :where(.MuiBadge-badge)': { backgroundColor: ground, color: ink } };
});

/** A tab's inline count pill, toned by what it asks for. */
const CountPill = styled('span', placed)<{ tone: NonNullable<TabCount['tone']>; place: TabPlace; picked: TabsProps['color'] }>(({ theme, tone, place, picked }) => {
  const { ground, ink, hot } = countOnTab(theme, tone, theme.palette.error, place, picked);
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: rem(theme, COUNT_PILL.height),
    minWidth: rem(theme, COUNT_PILL.height),
    padding: theme.spacing(0, COUNT_PILL.px),
    borderRadius: rem(theme, COUNT_PILL.radius),
    fontSize: rem(theme, COUNT_PILL.fontSize),
    fontWeight: COUNT_PILL.fontWeight,
    lineHeight: 1,
    backgroundColor: ground,
    color: ink,
    [TAB_HOVER]: { color: hot },
  };
});

const TABS_DEFAULTS: Partial<TabsProps> = {
  variant: 'default',
  size: 'md',
  color: 'primary',
  fullWidth: false,
  orientation: 'horizontal',
  showDividers: false,
  centered: false,
  scrollable: false,
  scrollButtons: 'auto',
  sticky: false,
  stickyOffset: 0,
  animateContent: false,
  animationDuration: 300,
  persistContent: false,
  disabled: false,
  loading: false };

/**
 * The props this component OWNS and MUI's `Tabs` does not understand (12-86).
 *
 * `rest` below is spread onto the DOM node, so anything left in it that React
 * cannot place on an element is reported — five `does not recognize the … prop`
 * warnings and three `Received false for a non-boolean attribute`, on every
 * render, in the browser console and in every host's jsdom output.
 *
 * An explicit list rather than `Object.keys(TABS_DEFAULTS)`, because the two
 * sets differ in both directions: `items`, `closeTabLabel`, `tabPanelProps` and
 * `loadingComponent` have no default and still must not reach the DOM, while
 * `orientation`, `centered` and `indicatorColor` are real MUI props that must.
 * An omission rather than more destructuring, so a prop added to `TabsProps`
 * costs a line here instead of an unused `_name` binding.
 *
 * Deliberately NOT here: `onFocus` and `onBlur`. They are ordinary DOM handlers
 * that reach the element through `rest` and nowhere else, so listing them would
 * silently stop them working.
 */
const OWN_PROPS = new Set<string>([
  'items',
  'closeTabLabel',
  'color',
  'size',
  'density',
  'fullWidth',
  'scrollable',
  'scrollButtons',
  'sticky',
  'stickyOffset',
  'animateContent',
  'animationDuration',
  'persistContent',
  'tabPanelProps',
  'loading',
  'loadingComponent',
]);

/** `props` with every {@link OWN_PROPS} key dropped — what is left is passthrough. */
const domPassthrough = (props: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(props).filter(([key]) => !OWN_PROPS.has(key)));

// Strips explicitly-undefined props before the merge, so `prop={undefined}`
// still falls back to the default as a destructuring default would.
const definedProps = (props: TabsProps): Partial<TabsProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<TabsProps>;

/**
 * The `scrollButtons` value handed to MUI (FUT-4408).
 *
 * A strip that does not scroll has no buttons. A scrollable one honours the
 * host: `false` drops the buttons entirely (the host may draw its own, or let
 * the strip be swiped), `true` keeps them on whether or not the row overflows,
 * and `'auto'` — the default — shows them while it does.
 *
 * The legacy strings `'desktop'`, `'on'` and `'off'` keep resolving to
 * `'auto'`, exactly as they always have: hosts already pass them (one passes
 * `'off'` on a scrollable strip and gets buttons today), so giving them a new
 * meaning in a patch release would move existing screens. They are deprecated
 * in `TabsProps`; a host that wants none passes `false`.
 */
const resolveScrollButtons = (
  scrollable: boolean | undefined,
  scrollButtons: TabsProps['scrollButtons'],
): 'auto' | boolean => {
  if (!scrollable) return false;
  if (typeof scrollButtons === 'boolean') return scrollButtons;
  return 'auto';
};

const buildTabsSx = ({
  fullWidth,
  sticky,
  stickyOffset,
  indicatorColor,
  disabled }: {
  fullWidth?: boolean;
  sticky?: boolean;
  /** The pinned list's `top`, already through the theme (the prop is design px). */
  stickyOffset: (theme: Theme) => string;
  indicatorColor?: string;
  disabled?: boolean;
}) => ({
  ...(fullWidth && { width: '100%' }),
  // Pin the tab list while panels scroll beneath it. Opaque background + bottom
  // divider so scrolled content does not show through.
  ...(sticky && {
    position: 'sticky',
    top: stickyOffset,
    zIndex: 2,
    backgroundColor: 'background.default',
    borderBottom: 1,
    borderColor: 'divider' }),
  ...(indicatorColor && {
    '& .MuiTabs-indicator': { background: (theme: Theme) => indicatorPaint(theme, indicatorColor).from } }),
  ...(disabled && { opacity: DISABLED_STRIP_OPACITY, pointerEvents: 'none' }) });

// A tab's label: icon, text, optional close affordance, optionally badged.
const TabLabel: React.FC<{
  item: TabItem;
  place: TabPlace;
  picked: TabsProps['color'];
  closeTabLabel: string;
  onClose: (event: React.MouseEvent | React.KeyboardEvent, tabId: string) => void;
}> = ({ item, place, picked, closeTabLabel, onClose }) => {
  const content = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: TAB_LABEL_GAP }}>
      {item.icon}
      <span>{item.label}</span>
      {item.count !== undefined && (
        <CountPill place={place} picked={picked} tone={item.count.tone ?? 'neutral'} data-tone={item.count.tone ?? 'neutral'}>
          {item.count.value}
        </CountPill>
      )}
      {item.closable && (
        <CloseButton
          place={place}
          onClick={(e) => onClose(e, item.id)}
          role="button"
          tabIndex={0}
          aria-label={closeTabLabel}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            onClose(e, item.id);
          }}
        >
          <Close fontSize="inherit" />
        </CloseButton>
      )}
    </Box>
  );

  if (item.badge === undefined) return content;

  return (
    <BadgeWrapper badgeContent={item.badge}>
      {content}
    </BadgeWrapper>
  );
};

type ResolvedTabs = TabsProps;

// The tab strip. Kept in this file because StyledTabs cannot cross a module
// boundary (TS2742).
const TabsBar: React.FC<
  ResolvedTabs & {
    rest: Record<string, unknown>;
    onChange: (event: React.SyntheticEvent, newValue: string) => void;
    onCloseTab: (event: React.MouseEvent | React.KeyboardEvent, tabId: string) => void;
  }
> = ({ rest, items, value, onChange, onCloseTab, dataTestId, ...p }) => (
  <StyledTabs
    {...rest}
    value={value}
    onChange={onChange}
    customVariant={p.variant}
    size={p.size}
    density={p.density}
    showDividers={p.showDividers}
    sticky={p.sticky}
    orientation={p.orientation}
    centered={p.centered}
    // MUI only scrolls when its own `variant` is `scrollable`; map our
    // `scrollable` flag onto it so overflowing tab rows actually scroll.
    variant={p.scrollable ? 'scrollable' : 'standard'}
    data-testid={dataTestId ? `${dataTestId}-list` : 'tabs-list'}
    scrollButtons={resolveScrollButtons(p.scrollable, p.scrollButtons)}
    // Phones get the buttons too unless the host says otherwise.
    allowScrollButtonsMobile={p.allowScrollButtonsMobile ?? p.scrollable}
    textColor={p.color}
    indicatorColor={p.color}
    sx={buildTabsSx({
      fullWidth: p.fullWidth,
      sticky: p.sticky,
      stickyOffset: sxRem(p.stickyOffset ?? 0),
      indicatorColor: p.indicatorColor,
      disabled: p.disabled })}
  >
    {items.map((item, index) => (
      <StyledTab
        key={item.id}
        customVariant={p.variant ?? 'default'}
        value={item.id}
        label={<TabLabel closeTabLabel={p.closeTabLabel} item={item} place={{ variant: p.variant ?? 'default', selected: item.id === value }} picked={p.color} onClose={onCloseTab} />}
        disabled={item.disabled || p.disabled}
        disableFocusRipple
        className={item.className}
        id={`tab-${item.id}`}
        aria-controls={drawsPanels({ items, density: p.density }) ? `tabpanel-${item.id}` : undefined}
        aria-disabled={item.disabled || p.disabled}
        data-testid={dataTestId ? `${dataTestId}-tab-${index}` : `tabs-tab-${index}`}
      />
    ))}
  </StyledTabs>
);

const TabsPanels: React.FC<ResolvedTabs> = ({
  items,
  value,
  variant,
  animateContent,
  animationDuration,
  persistContent,
  loading,
  loadingComponent,
  tabPanelProps,
  dataTestId }) => (
  <Box sx={{ mt: variant === 'enclosed' ? 0 : PANELS_GAP }}>
    {items.map((item, index) => (
      <CustomTabPanel
        key={item.id}
        id={item.id}
        value={value}
        animate={animateContent}
        animationDuration={animationDuration}
        persist={persistContent}
        loading={loading}
        loadingComponent={loadingComponent}
        className={tabPanelProps?.className}
        dataTestId={dataTestId}
        index={index}
      >
        {item.content}
      </CustomTabPanel>
    ))}
  </Box>
);

export const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  (tabsProps, ref) => {
    const resolved = { ...TABS_DEFAULTS, ...definedProps(tabsProps) } as TabsProps;
    const {
      // Destructured only to keep it OUT of `rest`, which is spread onto the
      // DOM node — `{...resolved}` below is what actually carries it to
      // `TabsBar`. Same reason as `value` on the next line.
      closeTabLabel: _closeTabLabel,
      value: _value,
      onChange,
      onTabClose,
      className,
      disabled,
      showDividers,
      variant,
      dataTestId,
      ...rest
    } = resolved;

    const handleChange = (event: React.SyntheticEvent, newValue: string) => {
      if (!disabled) onChange(event, newValue);
    };

    const handleTabClose = (event: React.MouseEvent | React.KeyboardEvent, tabId: string) => {
      event.stopPropagation();
      onTabClose?.(tabId);
    };

    return (
      <Box className={className} ref={ref} data-testid={dataTestId || 'tabs'}>
        {/* A pinned bar paints the page's own ground, so its labels read the page's inks. */}
        <OnPage off={!resolved.sticky}>
          <TabsBar
            {...resolved}
            // The destructuring above drops the props this component USES;
            // `domPassthrough` drops the ones it merely OWNS. Both have to go:
            // `rest` is spread onto the DOM node, and the second group is where
            // 12-86's warnings came from.
            rest={domPassthrough(rest as unknown as Record<string, unknown>)}
            onChange={handleChange}
            onCloseTab={handleTabClose}
          />
        </OnPage>

        {showDividers && variant !== 'enclosed' && <Divider />}

        {drawsPanels(resolved) && <TabsPanels {...resolved} />}
      </Box>
    );
  },
);

Tabs.displayName = 'Tabs';
