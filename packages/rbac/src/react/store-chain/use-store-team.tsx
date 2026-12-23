import { useState, type JSX, type ReactNode } from 'react';

import type { DataViewsCopy } from '@12-apps/ui/data-display/DataViews';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Input } from '@12-apps/ui/form/Input';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { useNetworkLoad } from '../network-team/use-network-load';

import { ChainPeople } from './chain-people';
import { storeName, type StoreChainOptions } from './options';
import type { StoreChainPort, StoreChainSnapshot } from './types';
import { useUrlSearch } from './use-url-search';

/** What the store's Equipe adds around its roster; all empty outside a network. */
interface StoreTeam {
  /** The chain read is still out: the screen draws neither layout. */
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

const NO_CHAIN: Pick<StoreChainPort, 'load'> = { load: () => Promise.resolve(null) };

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

/** A failed read, or the retry after one: today's screen, with the retry under the roster. */
function unread(
  failed: boolean,
  copy: StoreChainOptions['copy'],
  reload: () => Promise<void>,
): JSX.Element {
  if (!failed) return <LoadingState variant="skeleton" dataTestId="store-chain-loading" />;
  return (
    <ErrorState
      message={copy.loadFailed}
      retryLabel={copy.retry}
      onRetry={() => void reload()}
      dataTestId="store-chain-failed"
    />
  );
}

/** The layout of a store in a network: one search over "Da loja" and "Da rede". */
function inNetwork(
  copy: StoreChainOptions['copy'],
  snapshot: StoreChainSnapshot,
  [search, setSearch]: ReturnType<typeof useUrlSearch>,
): StoreTeam {
  const store = storeName(snapshot);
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
    after: <ChainPeople copy={copy} snapshot={snapshot} search={search} />,
    inviteNote: lines(copy.onlyHere(store)),
    editNote: (userId) =>
      userId === undefined
        ? null
        : lines(copy.onlyHere(store), snapshot.elsewhere.includes(userId) && copy.othersUnchanged),
  };
}

/** Stays true after a failed read, so reading again never takes the roster down. */
function useHasFailed(failed: boolean): boolean {
  const [hasFailed, setHasFailed] = useState(false);
  if (failed && !hasFailed) setHasFailed(true);
  return hasFailed;
}

export function useStoreTeam(options: StoreChainOptions | undefined): StoreTeam {
  const { data, reload } = useNetworkLoad(options?.port ?? NO_CHAIN);
  const url = useUrlSearch();
  const hasFailed = useHasFailed(data.status === 'failed');
  if (!options) return TODAY;
  if (data.status === 'ready') {
    return data.snapshot ? inNetwork(options.copy, data.snapshot, url) : TODAY;
  }
  // Which layout this store has is only known once the read answers.
  if (data.status === 'loading' && !hasFailed) return { ...TODAY, pending: true };
  return { ...TODAY, after: unread(data.status === 'failed', options.copy, reload) };
}
