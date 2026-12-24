import Close from '@mui/icons-material/Close';
import Badge from '@mui/material/Badge/index.js';
import Box from '@mui/material/Box/index.js';
import Divider from '@mui/material/Divider/index.js';
import MuiTab from '@mui/material/Tab/index.js';
import MuiTabs from '@mui/material/Tabs/index.js';
import { alpha, styled, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { CustomTabPanel } from './TabsPanel';
import {
  COUNT_PILL,
  drawsPanels,
  PANELS_GAP,
  TAB_BADGE,
  TAB_CLOSE,
  TAB_LABEL_GAP,
} from './Tabs.metrics';
import { buildTabsSx, TAB_CLOSE_CLASS, tabsRootStyles } from './Tabs.styles';
import type { TabCount, TabItem, TabsProps } from './Tabs.types';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, inkOn, softOnGrounds } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { absoluteInk } from '../../../tokens/ink';
import { pageAround, surfaceAround } from '../../../tokens/page-around';
import { discOnFill, solidOnFill } from '../../../tokens/palette-role';
import { rem, sxRem } from '../../../tokens/relative';
import { OnPageTheme, onHeld, useHeldRoot } from '../../../provider/PageTheme';

const StyledTabs = styled(MuiTabs, {
  shouldForwardProp: (prop) => !['customVariant', 'size', 'density', 'showDividers'].includes(prop as string) })<{ customVariant?: string; size?: string; density?: string; showDividers?: boolean }>(
  onHeld(({ theme, customVariant, size, density, showDividers, textColor }) => ({
    ...tabsRootStyles({ theme, customVariant, size, density, showDividers, textColor }) })),
);

const CloseButton = styled(Box)(onHeld(({ theme }) => ({
  marginLeft: theme.spacing(TAB_CLOSE.ml),
  padding: theme.spacing(TAB_CLOSE.p),
  width: rem(theme, TAB_CLOSE.size),
  height: rem(theme, TAB_CLOSE.size),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  borderRadius: '50%',
  color: theme.palette.action.active,
  '&:hover': {
    backgroundColor: alpha(tintOf(theme.palette.error), TAB_CLOSE.hoverWash),
    color: theme.palette.error.main } })));

/** The disc on a tab: on a selected pill it is held on that pill's own fill. */
const discOf = (theme: Theme, onPill: boolean) => {
  const { main, contrastText } = onPill ? solidOnFill(theme, theme.palette.error, theme.palette.primary) : theme.palette.error;
  return { backgroundColor: main, color: contrastText };
};

const BadgeWrapper = styled(Badge, { shouldForwardProp: (prop) => prop !== 'onPill' })<{ onPill: boolean }>(onHeld(({ theme, onPill }) => ({
  '& .MuiBadge-badge': {
    right: rem(theme, TAB_BADGE.right),
    top: rem(theme, TAB_BADGE.top),
    fontSize: rem(theme, TAB_BADGE.fontSize),
    minWidth: rem(theme, TAB_BADGE.size),
    height: rem(theme, TAB_BADGE.size),
    ...((theme.heldOn || onPill) && discOf(theme, onPill)),
    padding: 0 } })));

/** A tab's inline count pill, toned by what it asks for. */
const CountPill = styled('span', {
  shouldForwardProp: (prop) => !['tone', 'onFill', 'onPill'].includes(prop as string),
})<{ tone: NonNullable<TabCount['tone']>; onFill: boolean; onPill: boolean }>(onHeld(({ theme, tone, onFill, onPill }) => {
  // The ink is chosen on the paper, as natively. On a tab with a fill of its own the wash is laid on the paper too,
  // or the pill takes that fill; elsewhere it stays see-through, so it still shows on a raised Card in dark.
  // On a gradient Card's own ground the wash and the ink are the ones calculated there; on a Box a role fills, the
  // warning's ink is the one the Box hands down.
  const { action, background, text, warning } = (pageAround(theme) ?? theme).palette;
  const onPaper = (wash: string, own: string) => {
    const ground = inkOn(wash, background.paper);
    const seen = inkOn(own, ground);
    const held = holdContrast(seen, [ground], themeContrast(theme).text, absoluteInk(theme));
    // A see-through grey that misses gives way to the body's, see-through too: an opaque grey is lost on a coloured ground.
    const faint = own === text.secondary && !onFill ? text.primary : held;
    const disc = { ground, ink: held === seen ? own : faint };
    const { ground: laid, ink: read } = onPill ? discOnFill(theme, disc, theme.palette.primary) : disc;
    return { backgroundColor: onFill ? laid : wash, color: read };
  };
  const here = theme.palette;
  const { ink, washes: [warned] } = softOnGrounds(here.warning.dark, tintOf(warning), [COUNT_PILL.warningWash], theme, themeContrast(theme).text, absoluteInk(theme));
  const onStops = {
    neutral: { backgroundColor: here.action.selected, color: here.text.secondary },
    warning: { backgroundColor: warned && alpha(warned.color, warned.share), color: ink },
  };
  const handed = !onFill && surfaceAround(theme) ? { warning: { backgroundColor: alpha(tintOf(warning), COUNT_PILL.warningWash), color: here.warning.dark } } : {};
  const look = {
    neutral: onPaper(action.selected, text.secondary),
    warning: onPaper(alpha(tintOf(warning), COUNT_PILL.warningWash), warning.dark),
    ...(theme.heldOn && !onFill ? onStops : handed),
    danger: discOf(theme, onPill),
  }[tone];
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
    ...look,
  };
}));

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

// A tab's label: icon, text, optional close affordance, optionally badged.
const TabLabel: React.FC<{
  item: TabItem;
  onFill: boolean;
  /** The tab is a selected pill, a solid fill of the brand. */
  onPill: boolean;
  closeTabLabel: string;
  onClose: (event: React.MouseEvent | React.KeyboardEvent, tabId: string) => void;
}> = ({ item, onFill, onPill, closeTabLabel, onClose }) => {
  const content = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: TAB_LABEL_GAP }}>
      {item.icon}
      <span>{item.label}</span>
      {item.count !== undefined && (
        <CountPill onFill={onFill} onPill={onPill} tone={item.count.tone ?? 'neutral'} data-tone={item.count.tone ?? 'neutral'}>
          {item.count.value}
        </CountPill>
      )}
      {item.closable && (
        <CloseButton
          className={TAB_CLOSE_CLASS}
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
    <BadgeWrapper onPill={onPill} badgeContent={item.badge} color="error">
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
> = ({ rest, items, value, onChange, onCloseTab, dataTestId, ...p }) => {
  const held = useHeldRoot();
  return (
  <StyledTabs
    {...rest}
    value={value}
    onChange={onChange}
    customVariant={p.variant}
    size={p.size}
    density={p.density}
    showDividers={p.showDividers}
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
      <MuiTab
        {...held}
        key={item.id}
        value={item.id}
        label={
          <TabLabel
            closeTabLabel={p.closeTabLabel}
            item={item}
            onClose={onCloseTab}
            onFill={p.variant === 'enclosed' || (p.variant === 'pills' && item.id === value)}
            onPill={p.variant === 'pills' && item.id === value}
          />
        }
        disabled={item.disabled || p.disabled}
        className={item.className}
        id={`tab-${item.id}`}
        aria-controls={drawsPanels({ items, density: p.density }) ? `tabpanel-${item.id}` : undefined}
        aria-disabled={item.disabled || p.disabled}
        data-testid={dataTestId ? `${dataTestId}-tab-${index}` : `tabs-tab-${index}`}
      />
    ))}
  </StyledTabs>
  );
};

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
    // A pinned strip paints the page's own ground under itself, so it is read there.
    const Strip = resolved.sticky ? OnPageTheme : React.Fragment;

    return (
      <Box className={className} ref={ref} data-testid={dataTestId || 'tabs'}>
        <Strip>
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
        </Strip>

        {showDividers && variant !== 'enclosed' && <Divider />}

        {drawsPanels(resolved) && <TabsPanels {...resolved} />}
      </Box>
    );
  },
);

Tabs.displayName = 'Tabs';
