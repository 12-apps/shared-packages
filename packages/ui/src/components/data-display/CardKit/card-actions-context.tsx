'use client';

import type { JSX } from 'react';

import Snackbar from '@mui/material/Snackbar/index.js';

import { Alert } from '../Alert';

import {
  CARD_ACTION_ERROR_AUTO_HIDE_MS,
  CARD_ACTION_ERROR_TEST_ID,
  CardActionsContext,
  useCardActionsError,
  type CardActionsProviderProps,
} from './card-actions-context.core';

export { useCardActions } from './card-actions-context.core';

/**
 * The provider of the card wiring (see `./card-actions-context.core`).
 *
 * It renders ONE shared error snackbar, which is the whole reason the error
 * channel is here rather than per-menu: before it, every page carried its own
 * error alert and every menu had to find its page's.
 */
export function CardActionsProvider({
  tenantSlug,
  onRefresh,
  errorTitle,
  errorDismissLabel,
  autoHideMs = CARD_ACTION_ERROR_AUTO_HIDE_MS,
  onError,
  children,
}: CardActionsProviderProps): JSX.Element {
  const { error, notifyError, dismiss } = useCardActionsError(errorTitle, onError);

  return (
    <CardActionsContext.Provider value={{ tenantSlug, onRefresh, notifyError }}>
      {children}
      {onError === undefined && (
      <Snackbar
        open={error !== null}
        autoHideDuration={autoHideMs}
        onClose={dismiss}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <span>
          <Alert
            variant="danger"
            title={errorTitle}
            description={error ?? ''}
            closable
            closeLabel={errorDismissLabel}
            onClose={dismiss}
            data-testid={CARD_ACTION_ERROR_TEST_ID}
          />
        </span>
      </Snackbar>
      )}
    </CardActionsContext.Provider>
  );
}
