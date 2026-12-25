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

/**
 * What goes under today's screen after a failed read, and during the retry
 * after it. With `retrying`, the retry the button started keeps the failure
 * and its button up, busy, until the read answers (U2-R5), so the tap never
 * takes away what was tapped.
 */
export function unread(
  failed: boolean,
  copy: StoreChainOptions['copy'],
  reload: () => Promise<void>,
  retrying = false,
): JSX.Element {
  if (!failed && !retrying) return <LoadingState variant="skeleton" dataTestId="store-chain-loading" />;
  return (
    <ErrorState
      message={copy.loadFailed}
      retryLabel={copy.retry}
      onRetry={() => void reload()}
      retrying={retrying}
      dataTestId="store-chain-failed"
    />
  );
}
