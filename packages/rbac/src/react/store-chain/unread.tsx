import { useState, type JSX } from 'react';

import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';

import type { StoreChainOptions } from './options';

/** Stays true after a failed read, so reading again never takes today's screen down. */
export function useHasFailed(failed: boolean): boolean {
  const [hasFailed, setHasFailed] = useState(false);
  if (failed && !hasFailed) setHasFailed(true);
  return hasFailed;
}

/** What goes under today's screen after a failed read, and during the retry after it. */
export function unread(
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
