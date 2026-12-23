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
import type { StoreChainPort } from './types';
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

export function useStoreTeam(options: StoreChainOptions | undefined): StoreTeam {
  const { data, reload } = useNetworkLoad(options?.port ?? NO_CHAIN);
  const [search, setSearch] = useUrlSearch();
  // Set for good by a failed read, so reading again never takes the roster down.
  const [hasFailed, setHasFailed] = useState(false);
  if (data.status === 'failed' && !hasFailed) setHasFailed(true);
  const plain: StoreTeam = {
    pending: false,
    ownsSearch: false,
    before: null,
    after: null,
    gridCopy: (words) => words,
    inviteNote: null,
    editNote: () => null,
  };
  if (!options || (data.status === 'ready' && data.snapshot === null)) return plain;
  const { copy } = options;
  // Which layout this store has is only known once the read answers.
  if (data.status === 'loading' && !hasFailed) return { ...plain, pending: true };
  if (data.status !== 'ready' || data.snapshot === null) {
    return {
      ...plain,
      after:
        data.status === 'failed' ? (
          <ErrorState
            message={copy.loadFailed}
            retryLabel={copy.retry}
            onRetry={() => void reload()}
            dataTestId="store-chain-failed"
          />
        ) : (
          <LoadingState variant="skeleton" dataTestId="store-chain-loading" />
        ),
    };
  }
  const { snapshot } = data;
  const store = storeName(snapshot);
  return {
    ...plain,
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
