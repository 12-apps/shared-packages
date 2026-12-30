import { useEffect, useRef, useState, type RefObject, type JSX, type ReactNode } from 'react';

import type { DataViewsCopy } from '@12-apps/ui/data-display/DataViews';
import { Input } from '@12-apps/ui/form/Input';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { ChainPeople } from './chain-people';
import { storeName, type StoreChainOptions } from './options';
import type { StoreChainSnapshot } from './types';
import { chainLocked, unread } from './unread';
import { useChainRead } from './use-chain-read';
import { useUrlSearch } from './use-url-search';

/** What the store's Equipe adds around its roster; all empty outside a network. */
interface StoreTeam {
  /**
   * The first read is out, and whether the store has a network at all is not
   * known: `before` holds one placeholder and the roster waits under it, so a
   * store in no network never sees a frame drawn and then taken away (F8-R4).
   */
  pending: boolean;
  /** The one "Buscar pessoa" is up, so the roster draws none of its own. */
  ownsSearch: boolean;
  /** Above the roster: the search and "Da loja". */
  before: ReactNode;
  /** Under it: "Da rede". */
  after: ReactNode;
  /** The roster grid's words: a search with no match reads as in "Da rede" (C-Q8). */
  gridCopy: (words: DataViewsCopy) => DataViewsCopy;
  inviteNote: ReactNode;
  /** The lines on "Editar" (T-Q7). */
  editNote: (userId: string | undefined) => ReactNode;
}

/** Today's screen: what a store in no network gets. */
const TODAY: StoreTeam = {
  pending: false,
  ownsSearch: false,
  before: null,
  after: null,
  gridCopy: (words) => words,
  inviteNote: null,
  editNote: () => null,
};

function lines(...sentences: readonly (string | false)[]): JSX.Element {
  return (
    <Stack gap={0.5} py={1}>
      {sentences.map(
        (sentence) =>
          sentence && (
            <Text key={sentence} color="secondary">
              {sentence}
            </Text>
          ),
      )}
    </Stack>
  );
}

/**
 * The frame of a store that may be in a network: one search over "Da loja", and
 * `after` in "Da rede"'s place under the roster. It needs no snapshot, so it is
 * drawn while the chain read is out and stays the same nodes when it answers
 * (FUT-8315 F6): only "Da rede" changes.
 */
function chainFrame(
  copy: StoreChainOptions['copy'],
  { url: [search, setSearch], held }: FrameSearch,
  after: ReactNode,
): StoreTeam {
  return {
    ...TODAY,
    ownsSearch: true,
    before: (
      <Stack gap={2}>
        <Input
          type="search"
          placeholder={copy.search}
          aria-label={copy.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onFocus={held.onFocus}
          onBlur={held.onBlur}
          fullWidth
          size="sm"
          dataTestId="store-chain-search"
        />
        <Text weight="semibold">{copy.ownSection}</Text>
      </Stack>
    ),
    gridCopy: (words) =>
      search.trim()
        ? {
            ...words,
            grid: { ...words.grid, emptyFilteredTitle: copy.nobodyFound, emptyFilteredHint: '' },
          }
        : words,
    after,
  };
}

/** The layout of a store in a network: the frame, "Da rede" filled, and the notes that name the store. */
function inNetwork(
  copy: StoreChainOptions['copy'],
  snapshot: StoreChainSnapshot,
  search: FrameSearch,
): StoreTeam {
  const store = storeName(snapshot);
  return {
    ...chainFrame(copy, search, <ChainPeople copy={copy} snapshot={snapshot} search={search.url[0]} />),
    inviteNote: lines(copy.onlyHere(store)),
    editNote: (userId) =>
      userId === undefined
        ? null
        : lines(copy.onlyHere(store), snapshot.elsewhere.includes(userId) && copy.othersUnchanged),
  };
}

/** The frame's search: its text (the URL's `q`) and where its focus goes when the frame gives way. */
interface FrameSearch {
  url: ReturnType<typeof useUrlSearch>;
  held: { onFocus: () => void; onBlur: (event: { currentTarget: unknown }) => void };
}

/**
 * The roster's own search in whichever form its bar draws it: the box, or on a
 * narrow bar the magnifier the box is folded into (FUT-9076). One of the two is
 * always there, so the handoff needs no width of its own.
 */
const ROSTER_SEARCH = '[data-testid="team-search-all"], [data-testid="team-search-all-collapsed"]';

type Held = RefObject<boolean>;

/**
 * Whether the frame's box holds focus. Its blur is read a tick late: a box
 * removed with focus in it may report a blur on its way out, and that one must
 * not count, or the handoff below would never happen.
 */
function useHeldFocus(): [Held, FrameSearch['held']] {
  const focused = useRef(false);
  return [
    focused,
    {
      onFocus: () => {
        focused.current = true;
      },
      onBlur: (event) => {
        // A device's box says nothing about being on screen, and hands focus to no other.
        const box = event.currentTarget as { isConnected?: boolean } | null;
        setTimeout(() => {
          if (box?.isConnected !== false) focused.current = false;
        });
      },
    },
  ];
}

/**
 * When the frame gives way to today's screen (`ownsSearch` turns false), its box
 * leaves with focus in it and focus would fall to the page: the roster's own
 * search takes it, caret at the end of what was typed, which it shows already
 * because both read the URL's `q` (FUT-8315 F1-R4).
 */
function useSearchHandoff(focused: Held, ownsSearch: boolean): void {
  useEffect(() => {
    if (ownsSearch || !focused.current) return;
    focused.current = false;
    // Without a page there is no focus that falls to it.
    if (typeof document === 'undefined') return;
    const active = document.activeElement;
    if (!active || active === document.body) focusRosterSearch();
  }, [focused, ownsSearch]);
}

/** Focuses the roster's own search (its input, or the magnifier it is folded into), caret at the end. */
function focusRosterSearch(): void {
  const box = document.querySelector<HTMLElement>(ROSTER_SEARCH);
  if (!box) return;
  const target = box.matches('input') ? box : (box.querySelector('input') ?? box);
  target.focus();
  if (target instanceof HTMLInputElement) target.setSelectionRange(target.value.length, target.value.length);
}

export function useStoreTeam(options: StoreChainOptions | undefined): StoreTeam {
  const [focused, held] = useHeldFocus();
  const team = useTeamLayout(options, held);
  useSearchHandoff(focused, team.ownsSearch);
  return team;
}

function useTeamLayout(options: StoreChainOptions | undefined, held: FrameSearch['held']): StoreTeam {
  const { data, reload } = useChainRead(options);
  const search: FrameSearch = { url: useUrlSearch(), held };
  // Only the first read is out with nothing known; a read again runs after a failure.
  const [failedOnce, setFailedOnce] = useState(false);
  if (data.status === 'failed' && !failedOnce) setFailedOnce(true);
  if (!options) return TODAY;
  if (data.status === 'ready') {
    return data.snapshot ? inNetwork(options.copy, data.snapshot, search) : TODAY;
  }
  // Which layout the store has is known only once the read answers: until then one
  // placeholder sits where the frame and the roster go, and the answer draws either
  // in its place (FUT-8315 F6, F8-R4). Nothing the person saw or used goes away.
  if (data.status === 'loading' && !failedOnce) return { ...TODAY, pending: true, before: unread(false, options.copy, reload) };
  // A failed read, the retry after it and a plan that lacks "Da rede" keep the frame
  // drawn, with only "Da rede"'s place waiting under the roster (F3).
  if (data.status === 'locked') return chainFrame(options.copy, search, chainLocked(options.copy, data.upsell));
  return chainFrame(
    options.copy,
    search,
    unread(data.status === 'failed', options.copy, reload, failedOnce && data.status === 'loading'),
  );
}
