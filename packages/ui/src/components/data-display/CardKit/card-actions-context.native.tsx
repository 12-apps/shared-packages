import { useEffect, type JSX } from 'react';

import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { FixedLayer } from '../../utility/FixedLayer/FixedLayer.native';
import { Alert } from '../Alert/Alert.native';

import {
  CARD_ACTION_ERROR_AUTO_HIDE_MS,
  CARD_ACTION_ERROR_TEST_ID,
  CardActionsContext,
  useCardActionsError,
  type CardActionsProviderProps,
} from './card-actions-context.core';

export { useCardActions } from './card-actions-context.core';
export type { CardActionsProviderProps, CardActionsValue } from './card-actions-context.core';

/**
 * The provider of the card wiring on native (see `./card-actions-context.core`).
 *
 * The web's shared snackbar is a `FixedLayer` at the bottom edge holding the
 * same danger `Alert`, closed by its own button or after `autoHideMs`. The
 * timer restarts on every failure, the same words twice included (`shown`).
 * `FixedLayer` sits at the bottom of the view it is written in, so the provider
 * belongs at the screen's root, outside its scroll view (NATIVE-NOTES).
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
  const { error, shown, notifyError, dismiss } = useCardActionsError(errorTitle, onError);

  useEffect(() => {
    if (error === null) return undefined;
    const timer = setTimeout(dismiss, autoHideMs);
    return () => clearTimeout(timer);
  }, [error, shown, autoHideMs, dismiss]);

  return (
    <CardActionsContext.Provider value={{ tenantSlug, onRefresh, notifyError }}>
      {children}
      {onError === undefined && error !== null && (
        <FixedLayer edge="bottom">
          <Alert
            variant="danger"
            title={errorTitle}
            description={error}
            closable
            closeLabel={errorDismissLabel}
            onClose={dismiss}
            dataTestId={CARD_ACTION_ERROR_TEST_ID}
          />
        </FixedLayer>
      )}
    </CardActionsContext.Provider>
  );
}
(CardActionsProvider as InlineLevel).inlineLevel = seenThrough;
