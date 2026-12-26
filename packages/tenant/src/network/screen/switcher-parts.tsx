/**
 * What the switcher's frame holds: the search, then its hits or the sections
 * (the places opened last, the network's tree, the places outside), then the
 * host's add action. Each row is one button that chooses its place.
 */
import { Chip } from '@12-apps/ui/data-display/Chip';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Icon, type IconGlyph, type IconName } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type JSX, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

import type { TenantNetworkCopy } from './copy';
import type { TenantNetworkNode } from './model';
import type { TenantNetworkReadOutcome } from './read';
import type { TenantNetworkSwitcherCopy } from './switcher-copy';
import {
  isFew,
  recentEntries,
  searchEntries,
  type SwitcherEntry,
  type TenantSwitcherChoice,
  type TenantSwitcherPlace,
} from './switcher-model';
import type { TenantSwitcherTriggerShape, TenantSwitcherTriggerSize } from './switcher-trigger';

export interface TenantNetworkSwitcherProps {
  /** Where the person is now: the trigger shows its name and its row is marked. */
  readonly current: TenantSwitcherPlace;
  /**
   * The current place's whole name, for the trigger's tooltip and accessible
   * name (`copy.open(label)`), when the trigger shows a shorter one. Absent,
   * it is the name and its suffix.
   */
  readonly label?: string;
  /** Drawn after the current place's name in the trigger and never cut: only the name gives way. */
  readonly nameSuffix?: string;
  /** The ids opened last, newest first (the host keeps them, `rememberPlace` updates them). */
  readonly recent?: readonly string[];
  /** The places the person reaches outside any network of theirs. */
  readonly outside?: readonly TenantSwitcherPlace[];
  /** A short figure per place id, shown at the end of its row. */
  readonly figures?: Readonly<Record<string, string>>;
  /** Go to the chosen place: the host navigates. Not called for the current place. */
  readonly onChoose: (choice: TenantSwitcherChoice) => void;
  /** The add action at the end of the list; absent, there is none. */
  readonly onAdd?: () => void;
  /** Told each time the switcher opens (`true`) or closes (`false`): hold one-time prompts while it is open. */
  readonly onOpenChange?: (open: boolean) => void;
  /**
   * The trigger's shape: `auto` (the default) shows the name, cut with an
   * ellipsis past 220 px, and below 640 px only the icon and the chevron;
   * `named` always shows the name; `icon` always only the icon.
   */
  readonly trigger?: TenantSwitcherTriggerShape;
  /** The place's icon: before the name when given, and the icon-only trigger's (a neutral one when absent). */
  readonly icon?: IconName;
  /**
   * The place's icon as an imported glyph (`@12-apps/ui/icons/glyphs/StorefrontOutlined`),
   * drawn where `icon` would be. Given both, the glyph is drawn.
   */
  readonly iconGlyph?: IconGlyph;
  /**
   * The trigger's height and glyph size, with its `xxs` rung: pass the bar's own
   * (`HEADER_CONTROL` from `@12-apps/ui/form/HeaderButton`) so the trigger and its
   * neighbours follow one value. Absent, the trigger uses that same token.
   */
  readonly size?: TenantSwitcherTriggerSize;
}

export type SwitcherRead = { readonly state: 'loading' } | TenantNetworkReadOutcome;

const NO_IDS: readonly string[] = [];
const NO_FIGURES: Readonly<Record<string, string>> = {};

/** What every row needs to know besides its place. */
interface RowContext {
  readonly copy: TenantNetworkCopy;
  readonly words: TenantNetworkSwitcherCopy;
  readonly currentId: string;
  readonly figures: Readonly<Record<string, string>>;
  readonly onChoose: (entry: SwitcherEntry) => void;
}

interface PlaceRowProps {
  readonly at: RowContext;
  readonly entry: SwitcherEntry;
  readonly count?: number;
  readonly indent?: number;
  readonly testId: string;
}

/** One place: its name (and its path), its figure, its unit count; the whole row chooses it. */
function PlaceRow({ at, entry, count, indent = 0, testId }: PlaceRowProps): JSX.Element {
  const { choice, path } = entry;
  const current = choice.id === at.currentId;
  const figure = at.figures[choice.id];
  return (
    <RowButton
      aria-label={at.words.choose(choice.name)}
      current={current}
      onClick={() => at.onChoose(entry)}
      direction="row"
      align="center"
      gap={1}
      px={1.5}
      pl={1.5 + indent * 2}
      py={1}
      minHeight={44}
      radius="md"
      grow={1}
      bg={current ? 'selected' : undefined}
      data-testid={testId}
    >
      <Box direction="row" align="baseline" gap={1} grow={1} minWidth={0} wrap>
        <Text weight={current ? 'semibold' : undefined} wrapAnywhere>
          {choice.name}
        </Text>
        {path.length > 0 ? (
          <Text size="sm" color="secondary" wrapAnywhere>
            {path.join(' · ')}
          </Text>
        ) : null}
      </Box>
      {figure ? (
        <Text size="sm" color="secondary">
          {figure}
        </Text>
      ) : null}
      {count === undefined ? null : <Chip label={at.copy.unitCount(count)} size="sm" variant="soft" />}
      {current ? <Icon name="Check" size="sm" dataTestId="switcher-current-check" /> : null}
    </RowButton>
  );
}

function Section({ label, children }: { readonly label: string; readonly children: ReactNode }): JSX.Element {
  return (
    <Stack gap={0.25}>
      <Box px={1.5} pt={1}>
        <Text size="sm" color="secondary">
          {label}
        </Text>
      </Box>
      {children}
    </Stack>
  );
}

interface TreeRowProps {
  readonly at: RowContext;
  readonly node: TenantNetworkNode;
  readonly entry: SwitcherEntry;
  readonly depth: number;
  /** The group's toggle state, or `undefined` for a row with no toggle. */
  readonly open: boolean | undefined;
  readonly onToggle: () => void;
}

function TreeRow({ at, node, entry, depth, open, onToggle }: TreeRowProps): JSX.Element {
  const { place } = node;
  return (
    <Box direction="row" align="center" gap={0.5}>
      <PlaceRow
        at={at}
        entry={{ ...entry, path: [] }}
        count={place.kind === 'unit' ? undefined : node.units}
        indent={depth}
        testId={`switcher-row-${place.id}`}
      />
      {open === undefined ? null : (
        <Button
          variant="ghost"
          color="neutral"
          size="sm"
          aria-label={at.copy.toggle(place.name)}
          aria-expanded={open}
          onClick={onToggle}
          icon={<Icon name={open ? 'ExpandMore' : 'ChevronRight'} />}
          dataTestId={`switcher-toggle-${place.id}`}
        />
      )}
    </Box>
  );
}

interface TreeProps {
  readonly at: RowContext;
  readonly tree: readonly TenantNetworkNode[];
  readonly byId: ReadonlyMap<string, SwitcherEntry>;
  readonly openAll: boolean;
}

/** The network's tree: a network's rows always in sight, a group's only once opened (or when the places are few). */
function SwitcherTree({ at, tree, byId, openAll }: TreeProps): JSX.Element {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string): void =>
    setOpened((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const rows: JSX.Element[] = [];
  const visit = (node: TenantNetworkNode, depth: number): void => {
    const { place } = node;
    const entry = byId.get(place.id);
    if (!entry) return;
    const toggles = place.kind === 'group' && node.children.length > 0 && !openAll;
    rows.push(
      <TreeRow
        key={place.id}
        at={at}
        node={node}
        entry={entry}
        depth={depth}
        open={toggles ? opened.has(place.id) : undefined}
        onToggle={() => toggle(place.id)}
      />,
    );
    const shows = place.kind === 'network' || openAll || opened.has(place.id);
    if (shows) for (const child of node.children) visit(child, depth + 1);
  };
  for (const top of tree) visit(top, 0);
  return <Stack gap={0.25}>{rows}</Stack>;
}

interface SectionsProps {
  readonly at: RowContext;
  readonly read: SwitcherRead;
  readonly retry: () => void;
  readonly tree: readonly TenantNetworkNode[];
  readonly entries: readonly SwitcherEntry[];
  readonly recent: readonly string[];
}

/** No search typed: the places opened last, the network's tree (or its read's state), the places outside. */
function SwitcherSections({ at, read, retry, tree, entries, recent }: SectionsProps): JSX.Element {
  const few = isFew(tree);
  const recentRows = few ? [] : recentEntries(entries, recent);
  const outside = entries.filter((entry) => entry.choice.outside);
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.choice.id, entry])), [entries]);
  let network: ReactNode = null;
  if (read.state === 'loading') network = <LoadingState message={at.copy.loading} />;
  else if (read.state === 'failed') network = <ErrorState message={read.message} onRetry={retry} retryLabel={at.copy.retry} />;
  else if (tree.length > 0) {
    network = (
      <Section label={at.words.network}>
        <SwitcherTree at={at} tree={tree} byId={byId} openAll={few} />
      </Section>
    );
  }
  return (
    <>
      {recentRows.length > 0 ? (
        <Section label={at.words.recent}>
          {recentRows.map((entry) => (
            <PlaceRow key={entry.choice.id} at={at} entry={{ ...entry, path: [] }} testId={`switcher-recent-${entry.choice.id}`} />
          ))}
        </Section>
      ) : null}
      {network}
      {outside.length > 0 ? (
        <Section label={at.words.outside}>
          {outside.map((entry) => (
            <PlaceRow key={entry.choice.id} at={at} entry={entry} testId={`switcher-outside-${entry.choice.id}`} />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function Hits({ at, hits }: { readonly at: RowContext; readonly hits: readonly SwitcherEntry[] }): JSX.Element {
  if (hits.length === 0) {
    return (
      <Box px={1.5} py={2}>
        <Text color="secondary">{at.words.nothingFound}</Text>
      </Box>
    );
  }
  return (
    <Stack gap={0.25}>
      {hits.map((entry) => (
        <PlaceRow key={entry.choice.id} at={at} entry={entry} testId={`switcher-hit-${entry.choice.id}`} />
      ))}
    </Stack>
  );
}

interface SwitcherBodyProps {
  readonly copy: TenantNetworkCopy;
  readonly words: TenantNetworkSwitcherCopy;
  readonly props: TenantNetworkSwitcherProps;
  readonly read: SwitcherRead;
  readonly retry: () => void;
  readonly tree: readonly TenantNetworkNode[];
  readonly entries: readonly SwitcherEntry[];
  readonly choose: (entry: SwitcherEntry) => void;
  readonly add: (() => void) | undefined;
}

/**
 * Frames the search keeps asking for the focus after it mounts. A sheet still
 * sliding in refuses it at first (and its focus trap takes it), so one
 * `autoFocus` is not enough below 600 px; about half a second covers the slide.
 */
const FOCUS_TRIES = 30;

/**
 * Focuses the field once it mounts, frame after frame until it has taken the
 * focus once; then it stops, so a focus the person moves (or the close giving
 * it back to the button) is never taken back.
 */
function useFocusOnOpen(): RefObject<HTMLInputElement | null> {
  const field = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    let tries = 0;
    let frame = 0;
    const attempt = (): void => {
      const input = field.current;
      if (!input || tries >= FOCUS_TRIES) return;
      tries += 1;
      input.focus();
      if (input.ownerDocument.activeElement !== input) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, []);
  return field;
}

/** What the frame holds: the search, then its hits or the sections, then the add action. */
export function SwitcherBody({ copy, words, props, read, retry, tree, entries, choose, add }: SwitcherBodyProps): JSX.Element {
  const [typed, setTyped] = useState('');
  const search = useFocusOnOpen();
  const hits = useMemo(() => searchEntries(entries, typed), [entries, typed]);
  const at: RowContext = { copy, words, currentId: props.current.id, figures: props.figures ?? NO_FIGURES, onChoose: choose };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const first = hits[0];
    if (event.key !== 'Enter' || !first) return;
    event.preventDefault();
    choose(first);
  };
  return (
    <Box direction="column" gap={1} minHeight={0} grow={1}>
      <Input
        label={words.search}
        value={typed}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value)}
        onKeyDown={onKeyDown}
        inputRef={search}
        fullWidth
        dataTestId="switcher-search"
      />
      <Box direction="column" gap={1} minHeight={0} grow={1} shrink={1} scroll dataTestId="switcher-list">
        {typed.trim() === '' ? (
          <SwitcherSections at={at} read={read} retry={retry} tree={tree} entries={entries} recent={props.recent ?? NO_IDS} />
        ) : (
          <Hits at={at} hits={hits} />
        )}
        {add ? (
          <Box pt={0.5}>
            <Button variant="text" icon={<Icon name="Add" />} onClick={add} dataTestId="switcher-add">
              {words.add}
            </Button>
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
