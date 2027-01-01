/**
 * `createWebTenantOverview(config) → { NetworkOverview }` — the frame of a
 * network's overview: the figures row, the table of the open place (a group's
 * row the sum of everything under it, at any depth) and the notices that need
 * attention, grouped by unit in order of urgency.
 *
 * The frame takes its data as props and reads nothing: the places (the
 * network read's own `TenantNetworkTreePlace`), each unit's numbers, and the
 * notices. What a figure means, how it reads, which kinds of notice are most
 * urgent and every word are the host's config; what a name, a path step or
 * a notice's action opens is the host's callback. A host applying an event
 * passes the new data and the frame re-renders, keeping its open groups.
 * What the caller may see is the host's filter: the frame shows what it gets.
 */
import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Box } from '@12-apps/ui/layout/Box';
import { Columns } from '@12-apps/ui/layout/Columns';
import { Stack } from '@12-apps/ui/layout/Stack';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Heading } from '@12-apps/ui/typography/Heading';
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';

import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
import { TenantConfigError } from '../../validate';
import type { TenantNetworkTreePlace } from '../client-types';
import { assertOverviewCopy, type TenantOverviewCopy } from './copy';
import {
  firstOpen,
  noticeGroups,
  openPlace,
  type TenantOverviewNotice,
  type TenantOverviewPlace,
  type TenantOverviewValues,
} from './model';
import { FOCUS_TARGET } from './platform';
import { OverviewNotices } from './notices';
import { OverviewFigures, OverviewPath, OverviewTable, type TenantOverviewFigure } from './parts';

export type { TenantOverviewCopy } from './copy';
export type { TenantOverviewNotice, TenantOverviewValues } from './model';
export type { TenantOverviewFigure } from './parts';
export type { TenantNetworkTreePlace } from '../client-types';

export interface TenantOverviewWebConfig {
  /** The closed feature flag, read by the host on every render. `false` hides the frame. */
  isEnabled(): boolean;
  /** Every word the frame shows. */
  copy: TenantOverviewCopy;
  /** The figures, in the order of the figures row; the first one leads. */
  figures: readonly TenantOverviewFigure[];
  /** The kinds of notice, the most urgent first. */
  urgency: readonly string[];
}

/** The data the frame draws, as the host has it now. */
export type TenantOverviewRead =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly onRetry?: () => void }
  | {
      readonly state: 'ready';
      readonly places: readonly TenantNetworkTreePlace[];
      readonly values: TenantOverviewValues;
      readonly notices: readonly TenantOverviewNotice[];
    };

export interface TenantOverviewProps {
  readonly read: TenantOverviewRead;
  /** The network or group open; absent (or not in the places), the one top, or every top when there are several or they are units. */
  readonly placeId?: string;
  /**
   * A group's name, or a step of the path: open that place's overview. `null`
   * is the path's first step when the caller has several tops: open the view
   * of every top (drop the `placeId`). The frame then moves the focus to its
   * title, so a keyboard user carries on from the place just opened.
   */
  onOpenPlace(id: string | null): void;
  /** A unit's name: open the unit. */
  onOpenUnit(id: string): void;
  /** A notice's action. */
  onSeeNotice(notice: TenantOverviewNotice): void;
}

export interface TenantOverviewSurface {
  NetworkOverview: (props: TenantOverviewProps) => JSX.Element | null;
}

/** Below this window width the frame is one column, the notices first, and a group's unit count hides. */
const COMPACT_BELOW = 720;
/** The two columns' shares on a computer: figures and table, then the notices. */
const COLUMNS = [620, 364] as const;

function assertFigures(figures: unknown): void {
  if (!Array.isArray(figures)) throw new TenantConfigError('overview.figures', 'must be an array');
  figures.forEach((figure: unknown, index) => {
    const path = `overview.figures[${index}]`;
    if (figure === null || typeof figure !== 'object') throw new TenantConfigError(path, 'must be an object');
    const { key, label, column, format } = figure as Record<string, unknown>;
    for (const [name, word] of [['key', key], ['label', label]] as const) {
      if (typeof word !== 'string' || word.trim() === '') {
        throw new TenantConfigError(`${path}.${name}`, 'must be a non-empty string');
      }
    }
    if (column !== undefined && (typeof column !== 'string' || column.trim() === '')) {
      throw new TenantConfigError(`${path}.column`, 'must be a non-empty string when given');
    }
    if (typeof format !== 'function') throw new TenantConfigError(`${path}.format`, 'must be a function');
  });
}

function assertConfig(config: TenantOverviewWebConfig): void {
  if (config === null || typeof config !== 'object') throw new TenantConfigError('overview', 'is required');
  if (typeof config.isEnabled !== 'function') throw new TenantConfigError('overview.isEnabled', 'must be a function');
  assertOverviewCopy(config.copy, 'overview.copy');
  assertFigures(config.figures);
  const urgency: unknown = config.urgency;
  if (!Array.isArray(urgency) || urgency.some((kind) => typeof kind !== 'string')) {
    throw new TenantConfigError('overview.urgency', 'must be an array of notice kinds');
  }
}

interface ReadyProps extends Omit<TenantOverviewProps, 'read' | 'placeId' | 'onOpenPlace'> {
  readonly onOpenPlace: (id: string) => void;
  readonly config: TenantOverviewWebConfig;
  readonly read: Extract<TenantOverviewRead, { state: 'ready' }>;
  readonly open: TenantOverviewPlace;
  readonly compact: boolean;
}

/** The ready frame of one open place; its open groups live as long as that place is open. */
function ReadyOverview({ config, read, open, compact, onOpenPlace, onOpenUnit, onSeeNotice }: ReadyProps): JSX.Element {
  const { copy } = config;
  const { node, scope, rows, root } = open;
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => firstOpen(rows));
  const groups = useMemo(() => noticeGroups(scope, read.notices, config.urgency), [scope, read.notices, config.urgency]);
  if (scope.every((top) => top.units === 0)) {
    return <EmptyState title={copy.emptyTitle} description={copy.emptyBody} dataTestId="tenant-overview-empty" />;
  }
  const toggle = (id: string): void => {
    const next = new Set(opened);
    if (!next.delete(id)) next.add(id);
    setOpened(next);
  };
  const notices = <OverviewNotices copy={copy} groups={groups} onSeeNotice={onSeeNotice} />;
  const main = (
    <Stack gap={3} minWidth={0}>
      <OverviewFigures scope={scope} figures={config.figures} values={read.values} />
      <OverviewTable
        copy={copy}
        node={node}
        rows={rows}
        root={root}
        compact={compact}
        figures={config.figures}
        values={read.values}
        open={opened}
        onToggle={toggle}
        onOpenPlace={onOpenPlace}
        onOpenUnit={onOpenUnit}
      />
    </Stack>
  );
  if (compact) {
    return (
      <Stack gap={3}>
        {notices}
        {main}
      </Stack>
    );
  }
  return (
    <Columns columns={COLUMNS} from={COMPACT_BELOW} gap={3} align="start">
      {main}
      {notices}
    </Columns>
  );
}

/** The place a view shows, as one id: '' for the view of every top. Two `placeId`s that show the same view give the same id. */
function shownId(open: TenantOverviewPlace | undefined): string {
  return open?.node?.place.id ?? '';
}

/**
 * Opening a place from the frame re-mounts the view, and with it the button
 * the person pressed: once the host's new place shows, the focus goes to the
 * title, never the page. A place the host opens on its own leaves it alone.
 * The call remembers the place it asks to show, resolved as the frame
 * resolves `placeId`, so a host may write that place under any id that shows
 * it (the one top as no `placeId`, every top as ''). It lives until the
 * host's `placeId` moves: it focuses only when that move shows the place
 * asked for with a ready read, and it is dropped whatever the move shows, so
 * a failed read or a call the host ignored never steals a later focus.
 */
function useFocusOnOpen(
  placeId: string | undefined,
  read: TenantOverviewRead,
  open: TenantOverviewPlace | undefined,
  onOpenPlace: (id: string | null) => void,
): { readonly title: FocusPlace; readonly openFromFrame: (id: string | null) => void } {
  const title = useFocusPlace();
  const asked = useRef<{ readonly from: string | undefined; readonly shown: string } | null>(null);
  useEffect(() => {
    const call = asked.current;
    if (!call || placeId === call.from || read.state === 'loading') return;
    asked.current = null;
    if (read.state === 'ready' && shownId(open) === call.shown) title.node()?.focus();
  });
  const openFromFrame = (id: string | null): void => {
    const shown = read.state === 'ready' ? shownId(openPlace(read.places, id ?? undefined)) : undefined;
    asked.current = shown === undefined || shown === shownId(open) ? null : { from: placeId, shown };
    onOpenPlace(id);
  };
  return { title, openFromFrame };
}

export function createWebTenantOverview(config: TenantOverviewWebConfig): TenantOverviewSurface {
  assertConfig(config);
  const { copy } = config;

  type BodyProps = Omit<TenantOverviewProps, 'placeId' | 'onOpenPlace'> & {
    readonly onOpenPlace: (id: string) => void;
    readonly compact: boolean;
    readonly open: TenantOverviewPlace | undefined;
  };

  function Body({ read, open, ...actions }: BodyProps): JSX.Element {
    if (read.state === 'loading') return <LoadingState message={copy.loading} dataTestId="tenant-overview-loading" />;
    if (read.state === 'failed') {
      return (
        <ErrorState
          message={copy.failed}
          onRetry={read.onRetry}
          retryLabel={read.onRetry ? copy.retry : undefined}
          dataTestId="tenant-overview-error"
        />
      );
    }
    if (!open) return <EmptyState title={copy.emptyTitle} description={copy.emptyBody} dataTestId="tenant-overview-empty" />;
    return <ReadyOverview key={shownId(open)} config={config} read={read} open={open} {...actions} />;
  }

  function NetworkOverview(props: TenantOverviewProps): JSX.Element | null {
    const { read, placeId, onOpenPlace } = props;
    const compact = useCompact(COMPACT_BELOW);
    const places = read.state === 'ready' ? read.places : undefined;
    const open = useMemo(() => (places ? openPlace(places, placeId) : undefined), [places, placeId]);
    const { title, openFromFrame } = useFocusOnOpen(placeId, read, open, onOpenPlace);
    if (!config.isEnabled()) return null;
    const atGroup = open?.node !== undefined && !open.root ? open.node : undefined;
    return (
      <Box component="section" dataTestId="tenant-overview">
        <Stack gap={3}>
          <Stack gap={0.5}>
            <Heading level="h1" ref={title.attach} {...FOCUS_TARGET} dataTestId="tenant-overview-title">
              {atGroup ? atGroup.place.name : copy.title}
            </Heading>
            {atGroup && open ? <OverviewPath copy={copy} path={open.path} underEveryTop={open.underEveryTop} onOpenPlace={openFromFrame} /> : null}
          </Stack>
          <Body read={read} open={open} compact={compact} onOpenPlace={openFromFrame} onOpenUnit={props.onOpenUnit} onSeeNotice={props.onSeeNotice} />
        </Stack>
      </Box>
    );
  }

  return { NetworkOverview };
}
