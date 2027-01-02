import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import type { ElementType, ReactNode } from 'react';

import type { SectionNavCopy } from '../../../copy';
import { dimmedInk } from '../../../tokens/dimmed-ink';
import { rem } from '../../../tokens/scales';
import { asPage } from '../../../platform/as-page';

import { destinationState, isMenu, quietNamer } from './SectionNav.helpers';
import {
  Box,
  CONTROL_RESET,
  CountedIcon,
  NOT_LIVE,
  SlotIcon,
  VISUALLY_HIDDEN,
  controlProps,
  destinationControl,
  focusRing,
  isDimmed,
} from './SectionNav.parts';
import { navMuted, railRow } from './SectionNav.paint';
import { RailCreateMenu } from './SectionNav.railCreate';
import type {
  SectionNavAction,
  SectionNavBack,
  SectionNavDestination,
  SectionNavMenu,
  SectionNavProps,
} from './SectionNav.types';
import type { SectionNavBadge } from './SectionNav.types';
import { ownPaper } from '../../../tokens/own-paper';

/** The row's words, stacked: the label over its description. */
const ROW_WORDS_SX = { display: 'flex', flexDirection: 'column', minWidth: 0 } as const;

/** A rail row's look: icon and words, or the icon alone, centred, when compact. */
function railRowSx(theme: Theme, active: boolean, compact: boolean, dimmed: boolean): SxProps<Theme> {
  // A dimmed row still answers a tap: its words hold the theme's contrast, at rest and hovered.
  const notLive = dimmed ? dimmedInk(theme, { hovers: true }) : 'text.disabled';
  const row = railRow(theme, active);
  return {
    ...CONTROL_RESET,
    ...focusRing(theme, row.hover),
    position: compact ? 'relative' : undefined,
    display: 'flex',
    alignItems: 'center',
    justifyContent: compact ? 'center' : 'flex-start',
    gap: compact ? 0 : 1.5,
    width: '100%',
    minHeight: rem(theme, 40),
    px: compact ? 0 : 1.25,
    py: 0.75,
    borderRadius: 1,
    textAlign: 'start',
    color: row.word,
    bgcolor: row.ground,
    '&:hover': { bgcolor: row.hover },
    '& svg': { color: row.icon, fontSize: rem(theme, 20) },
    [NOT_LIVE]: { color: notLive, '& svg': { color: notLive } },
  } as SxProps<Theme>;
}

/**
 * One rail row: icon, label, and the count at the far end.
 *
 * Destinations and menu entries draw the same row — in the rail there is room
 * for everything, so the difference between "a place" and "an action" is the
 * section it sits in, not its shape.
 *
 * `active` is the look; `current` is what `aria-current` reports, and is a
 * link's claim only — an action row that is ON says so with `aria-pressed`,
 * which arrives in `control`. Omitted, `current` follows `active`.
 */
function RailRow({
  label,
  description,
  icon,
  count,
  quiet,
  quietLabel,
  active,
  current = active,
  copy,
  testId,
  control,
  loading = false,
  compact = false,
}: {
  label: string;
  description?: string;
  icon: ReactNode;
  count: SectionNavBadge | undefined;
  quiet?: number;
  quietLabel?: (count: number) => string;
  active: boolean;
  current?: boolean;
  copy: SectionNavCopy;
  testId: string;
  control: Record<string, unknown>;
  loading?: boolean;
  /** Icon only, centred: the label stays the row's name, out of sight, and its tooltip. */
  compact?: boolean;
}): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box
      {...control}
      aria-current={current ? 'page' : undefined}
      aria-busy={loading || undefined}
      title={compact ? label : undefined}
      data-testid={testId}
      sx={railRowSx(theme, active, compact, isDimmed(control, loading))}
    >
      <CountedIcon
        icon={<SlotIcon icon={icon} loading={loading} />}
        count={count}
        quiet={quiet}
        quietLabel={quietLabel}
        label={copy.badge}
        attentionLabel={copy.attention}
        testId={`${testId}-badge`}
      />
      <Box component="span" sx={compact ? VISUALLY_HIDDEN : ROW_WORDS_SX}>
        <Typography component="span" variant="body2" sx={{ fontWeight: active ? 700 : 500 }}>
          {label}
        </Typography>
        {description ? (
          <Typography component="span" variant="caption" color={railRow(theme, active).muted}>
            {description}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}

/** A heading between the rail's sections, in the sidebar's small-caps voice. */
function RailHeading({ children, compact = false }: { children: ReactNode; compact?: boolean }): React.JSX.Element {
  const theme = useTheme();
  return (
    <Typography
      variant="overline"
      color={navMuted(theme)}
      sx={compact ? VISUALLY_HIDDEN : { px: 1.25, pt: 1.5, lineHeight: 1.6 }}
    >
      {children}
    </Typography>
  );
}

/**
 * The `more` menu's groups, listed under its title — the rail has room for the
 * places it holds. A `disabled` menu has no trigger here to refuse, so every
 * row of it is inert instead. (`primary` folds behind one button instead —
 * `RailCreateMenu`.)
 */
function RailMenu({
  menu,
  linkComponent,
  copy,
  testId,
  compact,
}: {
  menu: SectionNavMenu;
  linkComponent: ElementType | undefined;
  copy: SectionNavCopy;
  testId: string;
  compact: boolean;
}): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box component="section" data-testid={testId} sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
      <RailHeading compact={compact}>{menu.title}</RailHeading>
      {menu.groups.map((group) => (
        <Box key={group.id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
          {group.title ? (
            <Typography variant="caption" color={navMuted(theme)} sx={compact ? VISUALLY_HIDDEN : { px: 1.25, pt: 0.5 }}>
              {group.title}
            </Typography>
          ) : null}
          {group.entries.map((entry) => (
            <RailRow
              key={entry.id}
              label={entry.label}
              description={entry.description}
              icon={entry.icon}
              count={entry.badge}
              quiet={entry.quietBadge}
              quietLabel={quietNamer(copy, entry.quietBadgeLabel)}
              active={entry.active === true}
              compact={compact}
              copy={copy}
              testId={entry.dataTestId ?? `${testId}-entry-${entry.id}`}
              control={controlProps({
                href: entry.href,
                linkComponent,
                inert: menu.disabled === true || entry.disabled === true,
                onClick: () => entry.onSelect?.(),
              })}
            />
          ))}
        </Box>
      ))}
    </Box>
  );
}

/** The way back out of the section, at the top of the rail. */
function RailBack({
  back,
  linkComponent,
  testId,
  compact,
}: {
  back: SectionNavBack;
  linkComponent: ElementType | undefined;
  testId: string;
  compact: boolean;
}): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box
      {...controlProps({ href: back.href, linkComponent })}
      title={compact ? back.label : undefined}
      data-testid={testId}
      sx={{
        ...CONTROL_RESET,
        ...focusRing(theme, theme.palette.action.hover),
        position: compact ? 'relative' : undefined,
        display: 'flex',
        alignItems: 'center',
        justifyContent: compact ? 'center' : 'flex-start',
        gap: compact ? 0 : 1,
        minHeight: compact ? rem(theme, 40) : undefined,
        px: compact ? 0 : 1.25,
        py: 0.75,
        mb: 0.5,
        borderRadius: 1,
        color: navMuted(theme),
        '&:hover': { bgcolor: 'action.hover', color: railRow(theme, false).word },
        '& svg': { fontSize: rem(theme, 20) },
      }}
    >
      {/* Compact, the icon is all that is drawn: a back with none gets the arrow. */}
      {back.icon ?? (compact ? <ArrowBackIcon aria-hidden /> : null)}
      <Typography component="span" variant="body2" sx={compact ? VISUALLY_HIDDEN : { fontWeight: 600 }}>
        {back.label}
      </Typography>
    </Box>
  );
}

/** A primary that ACTS, as one row: there is no sheet to list on a wide screen. */
function RailAction({
  action,
  linkComponent,
  copy,
  testId,
  compact,
}: {
  action: SectionNavAction;
  linkComponent: ElementType | undefined;
  copy: SectionNavCopy;
  testId: string;
  compact: boolean;
}): React.JSX.Element {
  return (
    <RailRow
      compact={compact}
      label={action.label}
      icon={action.icon}
      count={undefined}
      active={false}
      copy={copy}
      testId={action.dataTestId ?? testId}
      loading={action.loading === true}
      control={controlProps({
        href: undefined,
        linkComponent,
        inert: action.disabled === true,
        busy: action.loading === true,
        dimmed: action.dimmed === true,
        onClick: action.onSelect,
      })}
    />
  );
}

/** A destination as a row: a link, or an action (a toggle when it carries `active`). */
function RailDestination({
  destination,
  linkComponent,
  copy,
  testId,
  compact,
}: {
  destination: SectionNavDestination;
  linkComponent: ElementType | undefined;
  copy: SectionNavCopy;
  testId: string;
  compact: boolean;
}): React.JSX.Element {
  const { current, lit } = destinationState(destination);
  return (
    <RailRow
      compact={compact}
      label={destination.label}
      icon={destination.icon}
      count={destination.badge}
      quiet={destination.quietBadge}
      quietLabel={quietNamer(copy, destination.quietBadgeLabel)}
      active={lit}
      current={current}
      copy={copy}
      testId={testId}
      loading={destination.loading === true}
      control={destinationControl(destination, linkComponent, () => destination.onSelect?.())}
    />
  );
}

/**
 * The wide-screen layout: a vertical rail — the way back, the heading, a
 * `primary` menu as one button that opens it (FUT-3015), the destinations, a
 * `primary` action as a row, then `more` listed in full.
 *
 * It fills the column the host gives it and scrolls on its own, like the
 * sidebar it stands in for. `compact` draws every row as its icon for a
 * column 64px wide; the words stay the rows' names.
 */
export const SectionNavRail = asPage(function SectionNavRail({
  label,
  destinations,
  primary,
  more,
  back,
  heading,
  linkComponent,
  copy,
  dataTestId,
  compact = false,
}: Required<Pick<SectionNavProps, 'label' | 'destinations' | 'copy' | 'dataTestId'>> &
  Pick<SectionNavProps, 'primary' | 'more' | 'back' | 'heading' | 'compact'> & {
    linkComponent: ElementType | undefined;
  }): React.JSX.Element {
  return (
    <Box
      component="nav"
      aria-label={label}
      data-testid={dataTestId}
      sx={(theme) => ({
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
        height: '100%',
        overflowY: 'auto',
        px: 1,
        py: 1.5,
        ...ownPaper(theme),
      })}
    >
      {back ? (
        <RailBack back={back} linkComponent={linkComponent} testId={`${dataTestId}-back`} compact={compact} />
      ) : null}
      {heading ? <RailHeading compact={compact}>{heading}</RailHeading> : null}
      {isMenu(primary) ? (
        <RailCreateMenu
          menu={primary}
          linkComponent={linkComponent}
          copy={copy}
          testId={`${dataTestId}-primary`}
          compact={compact}
        />
      ) : null}
      {destinations.map((destination) => (
        <RailDestination
          key={destination.id}
          destination={destination}
          linkComponent={linkComponent}
          copy={copy}
          testId={destination.dataTestId ?? `${dataTestId}-dest-${destination.id}`}
          compact={compact}
        />
      ))}
      {primary && !isMenu(primary) ? (
        <RailAction
          action={primary}
          linkComponent={linkComponent}
          copy={copy}
          testId={`${dataTestId}-primary`}
          compact={compact}
        />
      ) : null}
      {more ? (
        <RailMenu menu={more} linkComponent={linkComponent} copy={copy} testId={`${dataTestId}-more`} compact={compact} />
      ) : null}
    </Box>
  );
});
