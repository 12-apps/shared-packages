import type { JSX } from 'react';

import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';

import type { StoreChainOptions } from './options';
import { PT_BR_STORE_CHAIN_LOCKED } from './pt-BR';

/**
 * What goes under today's screen while the chain read is out, after it failed,
 * and during the retry after that. Today's screen never waits for it (FUT-8315
 * F3): only "Da rede" has its own loading.
 */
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

/**
 * "Da rede" when the network's plan does not include it (FUT-8315 F2): a note
 * with its one action, in the section's place. Only the tap offers the plan.
 */
export function chainLocked(copy: StoreChainOptions['copy'], upsell: () => void): JSX.Element {
  const locked = copy.locked ?? PT_BR_STORE_CHAIN_LOCKED;
  return (
    <EmptyState
      variant="action"
      title={copy.chainSection}
      description={locked.body}
      primaryAction={{ label: locked.action, onClick: upsell }}
      dataTestId="store-chain-locked"
    />
  );
}
