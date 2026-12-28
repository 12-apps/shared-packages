import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/**
 * The ambient wiring a self-contained row/card menu needs, and nothing else.
 *
 * A menu that owns its own popups still needs three things it cannot know: the
 * tenant it is acting inside, what to do after a write lands, and somewhere to
 * put a failure. Passing those down through the grid, the layout and the card
 * is four props of drilling per entity; holding them in context is one.
 *
 * Kept deliberately SMALL — it is not an edit-dialog host. A menu that read its
 * dialogs from here would stop being portable, because the set of dialogs is
 * per-entity. What it may read is the three facts below.
 *
 * Neutral (no MUI, no react-native): both providers fill this one context, so
 * `useCardActions` and the two confirm hooks are the same on either renderer.
 */
export interface CardActionsValue {
  /** The tenant every action in this subtree acts inside. */
  tenantSlug: string;
  /** Re-read the list after a write. */
  onRefresh: () => void;
  /** Surface a failed action's message (the shared snackbar). */
  notifyError: (message: string) => void;
}

/** What both `CardActionsProvider`s take. */
export interface CardActionsProviderProps {
  tenantSlug: string;
  onRefresh: () => void;
  /**
   * The snackbar's heading — required, no default.
   *
   * It is the one sentence this provider renders on its own, and a default
   * would be the origin's language shipped as a finished-looking silence. The
   * MESSAGE beside it comes from whatever failed, which is already the host's.
   */
  errorTitle: string;
  /** The dismiss on that alert, which carries a glyph only. REQUIRED. */
  errorDismissLabel: string;
  /** How long the snackbar stays up, in ms. */
  autoHideMs?: number;
  /**
   * Hand a failure to the HOST's own toast channel instead of this provider's
   * snackbar. Given, the provider draws nothing of its own: an app with one
   * toast column (every toast in one place, in one look) passes its `toast`
   * here, so a card's failure lands with every other toast rather than in a
   * corner of its own. It receives the same heading and message the snackbar
   * would have shown.
   */
  onError?: (title: string, message: string) => void;
  children: ReactNode;
}

/** The snackbar's default lifetime, on both renderers. */
export const CARD_ACTION_ERROR_AUTO_HIDE_MS = 6_000;

/** The test id of the shared error alert, on both renderers. */
export const CARD_ACTION_ERROR_TEST_ID = 'card-action-error';

export const CardActionsContext = createContext<CardActionsValue | null>(null);

/**
 * The provider's state: the message on show (null: none), how many failures
 * were shown so far (a second failure restarts a timed snackbar even with the
 * same words), and the channel the context hands out, which goes to the host's
 * `onError` when one is given.
 */
export function useCardActionsError(
  errorTitle: string,
  onError: CardActionsProviderProps['onError'],
): { error: string | null; shown: number; notifyError: (message: string) => void; dismiss: () => void } {
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const notifyError = useCallback(
    (message: string) => {
      if (onError) {
        onError(errorTitle, message);
        return;
      }
      setShown((count) => count + 1);
      setError(message);
    },
    [onError, errorTitle],
  );
  const dismiss = useCallback(() => setError(null), []);
  return { error, shown, notifyError, dismiss };
}

/**
 * Read the tenant + refresh + error wiring.
 *
 * THROWS outside a provider rather than answering a null object, deliberately:
 * a menu whose `onRefresh` silently did nothing would leave the operator
 * looking at a stale row after a delete that worked, which reads as the delete
 * having failed. Failing at mount says where the provider is missing.
 */
export function useCardActions(): CardActionsValue {
  const value = useContext(CardActionsContext);
  if (!value) {
    throw new Error('useCardActions must be used within a CardActionsProvider');
  }
  return value;
}
