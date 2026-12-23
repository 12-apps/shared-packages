/**
 * The switcher: a button with the current place's name that opens, under it
 * (a popover) or from the bottom on a narrow screen (a sheet), the places the
 * person can go to: a search over every group and unit at any depth, the
 * places opened last, the network's tree with its groups closed, the places
 * outside any network, and the host's add action. It reads the tree through
 * the same `readTree` as the network screen and draws it from the same model;
 * where to go is the host's (`onChoose`).
 */
import { Chip } from '@12-apps/ui/data-display/Chip';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Popover } from '@12-apps/ui/data-display/Popover';
import { Sheet } from '@12-apps/ui/data-display/Sheet';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import type { TenantNetworkWebConfig } from '../react';
import type { TenantNetworkCopy } from './copy';
import { buildTree, type TenantNetworkNode } from './model';
import { readNetworkTree, type TenantNetworkReadOutcome } from './read';
import type { TenantNetworkSwitcherCopy } from './switcher-copy';
import {
  isFew,
  nothingToSwitch,
  recentEntries,
  searchEntries,
  switcherEntries,
  type SwitcherEntry,
  type TenantSwitcherChoice,
  type TenantSwitcherPlace,
} from './switcher-model';

/** Below this width the switcher comes up from the bottom as a sheet. */
const COMPACT_PX = 600;
/** The popover's width, in design px. */
const POPOVER_WIDTH = 340;

export interface TenantNetworkSwitcherProps {
  /** Where the person is now: the trigger shows its name and its row is marked. */
  readonly current: TenantSwitcherPlace;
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
}

type SwitcherRead = { readonly state: 'loading' } | TenantNetworkReadOutcome;

const NO_PLACES: readonly TenantSwitcherPlace[] = [];
const NO_IDS: readonly string[] = [];
const NO_FIGURES: Readonly<Record<string, string>> = {};

function useSwitcherRead(config: TenantNetworkWebConfig): [SwitcherRead, () => void] {
  const [read, setRead] = useState<SwitcherRead>({ state: 'loading' });
  const live = useRef(true);
  const load = useCallback((): void => {
    setRead({ state: 'loading' });
    void readNetworkTree(config, 'tenant-network.switcher.read').then((outcome) => {
      if (live.current) setRead(outcome);
    });
  }, [config]);
  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
    };
  }, [load]);
  return [read, load];
}

interface PlaceRowProps {
  readonly copy: TenantNetworkCopy;
  readonly words: TenantNetworkSwitcherCopy;
  readonly entry: SwitcherEntry;
  readonly current: boolean;
  readonly count?: number;
  readonly figure?: string;
  readonly indent?: number;
  readonly onChoose: (entry: SwitcherEntry) => void;
  readonly testId: string;
}

/** One place: its name (and its path), its unit count, its figure; the whole row chooses it. */
function PlaceRow({ copy, words, entry, current, count, figure, indent = 0, onChoose, testId }: PlaceRowProps): JSX.Element {
  const { choice, path } = entry;
  return (
    <RowButton
      aria-label={words.choose(choice.name)}
      current={current}
      onClick={() => onChoose(entry)}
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
        <Text weight={choice.kind === 'unit' ? 'normal' : 'semibold'} color={current ? 'primary' : undefined} wrapAnywhere>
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
      {count === undefined ? null : <Chip label={copy.unitCount(count)} size="sm" variant="soft" />}
    </RowButton>
  );
}

function SectionLabel({ children }: { readonly children: string }): JSX.Element {
  return (
    <Box px={1.5} pt={1}>
      <Text size="sm" color="secondary" weight="semibold">
        {children}
      </Text>
    </Box>
  );
}

interface TreeProps {
  readonly copy: TenantNetworkCopy;
  readonly words: TenantNetworkSwitcherCopy;
  readonly tree: readonly TenantNetworkNode[];
  readonly byId: ReadonlyMap<string, SwitcherEntry>;
  readonly currentId: string;
  readonly figures: Readonly<Record<string, string>>;
  readonly openAll: boolean;
  readonly onChoose: (entry: SwitcherEntry) => void;
}

/** The network's tree: a network's rows always in sight, a group's only once opened (or when the places are few). */
function SwitcherTree({ copy, words, tree, byId, currentId, figures, openAll, onChoose }: TreeProps): JSX.Element {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string): void =>
    setOpened((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const rows: ReactNode[] = [];
  const visit = (node: TenantNetworkNode, depth: number): void => {
    const { place } = node;
    const entry = byId.get(place.id);
    if (!entry) return;
    const group = place.kind === 'group';
    const showsChildren = place.kind === 'network' || openAll || opened.has(place.id);
    rows.push(
      <Box key={place.id} direction="row" align="center" gap={0.5}>
        <PlaceRow
          copy={copy}
          words={words}
          entry={{ ...entry, path: [] }}
          current={place.id === currentId}
          count={place.kind === 'unit' ? undefined : node.units}
          figure={figures[place.id]}
          indent={depth}
          onChoose={onChoose}
          testId={`switcher-row-${place.id}`}
        />
        {group && node.children.length > 0 && !openAll ? (
          <Button
            variant="ghost"
            color="neutral"
            size="sm"
            aria-label={copy.toggle(place.name)}
            aria-expanded={opened.has(place.id)}
            onClick={() => toggle(place.id)}
            icon={<Icon name={opened.has(place.id) ? 'ExpandMore' : 'ChevronRight'} />}
            dataTestId={`switcher-toggle-${place.id}`}
          />
        ) : null}
      </Box>,
    );
    if (showsChildren) for (const child of node.children) visit(child, depth + 1);
  };
  for (const top of tree) visit(top, 0);
  return <Stack gap={0.25}>{rows}</Stack>;
}

interface BodyProps {
  readonly config: TenantNetworkWebConfig;
  readonly words: TenantNetworkSwitcherCopy;
  readonly props: TenantNetworkSwitcherProps;
  readonly read: SwitcherRead;
  readonly retry: () => void;
  readonly tree: readonly TenantNetworkNode[];
  readonly entries: readonly SwitcherEntry[];
  readonly choose: (entry: SwitcherEntry) => void;
  readonly add: (() => void) | undefined;
}

/** What the frame holds: the search, then its hits or the sections, then the add action. */
function SwitcherBody({ config, words, props, read, retry, tree, entries, choose, add }: BodyProps): JSX.Element {
  const { copy } = config;
  const [typed, setTyped] = useState('');
  const hits = useMemo(() => searchEntries(entries, typed), [entries, typed]);
  const searching = typed.trim() !== '';
  const few = isFew(tree);
  const recent = few ? [] : recentEntries(entries, props.recent ?? NO_IDS);
  const outside = entries.filter((entry) => entry.choice.outside);
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.choice.id, entry])), [entries]);
  const figures = props.figures ?? NO_FIGURES;
  const row = (entry: SwitcherEntry, prefix: string): JSX.Element => (
    <PlaceRow
      key={`${prefix}-${entry.choice.id}`}
      copy={copy}
      words={words}
      entry={entry}
      current={entry.choice.id === props.current.id}
      figure={figures[entry.choice.id]}
      onChoose={choose}
      testId={`switcher-${prefix}-${entry.choice.id}`}
    />
  );
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const first = hits[0];
    if (event.key !== 'Enter' || !first) return;
    event.preventDefault();
    choose(first);
  };
  return (
    <Stack gap={1}>
      <Input
        label={words.search}
        value={typed}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value)}
        onKeyDown={onKeyDown}
        autoFocus
        fullWidth
        dataTestId="switcher-search"
      />
      {searching ? (
        hits.length > 0 ? (
          <Stack gap={0.25}>{hits.map((entry) => row(entry, 'hit'))}</Stack>
        ) : (
          <Box px={1.5} py={2}>
            <Text color="secondary">{words.nothingFound}</Text>
          </Box>
        )
      ) : (
        <>
          {recent.length > 0 ? (
            <Stack gap={0.25}>
              <SectionLabel>{words.recent}</SectionLabel>
              {recent.map((entry) => row({ ...entry, path: [] }, 'recent'))}
            </Stack>
          ) : null}
          {read.state === 'loading' ? (
            <LoadingState message={copy.loading} />
          ) : read.state === 'failed' ? (
            <ErrorState message={read.message} onRetry={retry} retryLabel={copy.retry} />
          ) : tree.length > 0 ? (
            <Stack gap={0.25}>
              <SectionLabel>{words.network}</SectionLabel>
              <SwitcherTree
                copy={copy}
                words={words}
                tree={tree}
                byId={byId}
                currentId={props.current.id}
                figures={figures}
                openAll={few}
                onChoose={choose}
              />
            </Stack>
          ) : null}
          {outside.length > 0 ? (
            <Stack gap={0.25}>
              <SectionLabel>{words.outside}</SectionLabel>
              {outside.map((entry) => row(entry, 'outside'))}
            </Stack>
          ) : null}
        </>
      )}
      {add ? (
        <Box pt={0.5}>
          <Button variant="text" icon={<Icon name="Add" />} onClick={add} dataTestId="switcher-add">
            {words.add}
          </Button>
        </Box>
      ) : null}
    </Stack>
  );
}

/** The switcher component a host mounts in its top bar, bound to the network config. */
export function createSwitcher(
  config: TenantNetworkWebConfig,
  words: TenantNetworkSwitcherCopy,
): (props: TenantNetworkSwitcherProps) => JSX.Element | null {
  function Switcher(props: TenantNetworkSwitcherProps): JSX.Element | null {
    const { copy } = config;
    const [read, retry] = useSwitcherRead(config);
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement | null>(null);
    const wasOpen = useRef(false);
    const compact = useCompact(COMPACT_PX);
    const outsidePlaces = props.outside ?? NO_PLACES;
    const tree = useMemo(() => (read.state === 'ready' ? buildTree(read.places) : []), [read]);
    const entries = useMemo(() => switcherEntries(tree, outsidePlaces), [tree, outsidePlaces]);

    useEffect(() => {
      if (wasOpen.current && !open) trigger.current?.focus();
      wasOpen.current = open;
    }, [open]);

    const close = useCallback((): void => setOpen(false), []);
    const choose = useCallback(
      (entry: SwitcherEntry): void => {
        setOpen(false);
        if (entry.choice.id !== props.current.id) props.onChoose(entry.choice);
      },
      [props],
    );
    const onAdd = props.onAdd;
    const add = onAdd
      ? (): void => {
          setOpen(false);
          onAdd();
        }
      : undefined;

    if (!config.isEnabled()) return null;
    const fewOutside = new Set(outsidePlaces.map((place) => place.id)).size <= 1;
    if (read.state === 'loading' && fewOutside && !open) return null;
    if ((read.state === 'ready' || read.state === 'forbidden') && nothingToSwitch(tree, outsidePlaces)) return null;

    const body = (
      <SwitcherBody
        config={config}
        words={words}
        props={props}
        read={read}
        retry={retry}
        tree={tree}
        entries={entries}
        choose={choose}
        add={add}
      />
    );
    return (
      <>
        <Button
          ref={trigger}
          variant="ghost"
          color="neutral"
          icon={<Icon name="KeyboardArrowDown" />}
          iconPosition="right"
          aria-label={words.open(props.current.name)}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
          dataTestId="switcher-trigger"
        >
          {props.current.name}
        </Button>
        {compact ? (
          <Sheet
            open={open}
            onOpenChange={(next) => {
              if (!next) close();
            }}
            position="bottom"
            size="xl"
            title={words.title}
            showCloseButton
            closeLabel={copy.close}
            asDialog
            dataTestId="switcher"
          >
            {open ? body : null}
          </Sheet>
        ) : (
          <Popover
            open={open}
            anchorEl={trigger.current}
            onClose={close}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            maxWidth={POPOVER_WIDTH}
            paperStyle={{ maxHeight: '70vh' }}
            dataTestId="switcher"
          >
            <Box width={POPOVER_WIDTH} maxWidth="100%" p={1.5} role="dialog" aria-label={words.title}>
              <Stack gap={1}>
                <Box direction="row" align="center" justify="between" gap={1}>
                  <Text weight="semibold">{words.title}</Text>
                  <Button variant="text" color="neutral" size="sm" onClick={close} dataTestId="switcher-close">
                    {copy.close}
                  </Button>
                </Box>
                {body}
              </Stack>
            </Box>
          </Popover>
        )}
      </>
    );
  }
  return Switcher;
}
