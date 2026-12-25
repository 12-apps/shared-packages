import type { JSX, ReactNode } from 'react';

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
  [search, setSearch]: ReturnType<typeof useUrlSearch>,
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
  url: ReturnType<typeof useUrlSearch>,
): StoreTeam {
  const store = storeName(snapshot);
  return {
    ...chainFrame(copy, url, <ChainPeople copy={copy} snapshot={snapshot} search={url[0]} />),
    inviteNote: lines(copy.onlyHere(store)),
    editNote: (userId) =>
      userId === undefined
        ? null
        : lines(copy.onlyHere(store), snapshot.elsewhere.includes(userId) && copy.othersUnchanged),
  };
}

export function useStoreTeam(options: StoreChainOptions | undefined): StoreTeam {
  const { data, reload } = useChainRead(options);
  const url = useUrlSearch();
  if (!options) return TODAY;
  if (data.status === 'ready') {
    return data.snapshot ? inNetwork(options.copy, data.snapshot, url) : TODAY;
  }
  // Until the read says the store is in no network, the frame is drawn whole and
  // only "Da rede" waits (FUT-8315 F3, F6): loading, a failed read, the retry after
  // it and a plan that lacks it all sit under the roster, so nothing above it moves.
  if (data.status === 'locked') return chainFrame(options.copy, url, chainLocked(options.copy, data.upsell));
  return chainFrame(options.copy, url, unread(data.status === 'failed', options.copy, reload));
}
