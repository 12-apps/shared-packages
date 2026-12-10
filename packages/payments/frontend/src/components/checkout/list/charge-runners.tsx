/**
 * The charges the one list starts once an order is held (FUT-3592,
 * FUT-3685): the CARD — the buyer's saved card or the one they typed — and a
 * wallet's sheet, Google Pay's or Apple Pay's. Each is the existing money path (`useCardSubmit`,
 * `useWalletCharge`), run with no button of its own: the list's bar already
 * was the button, and its 5-second window the buyer's chance to stop it.
 *
 * Mounted only while a charge is under way, so a runner never outlives the
 * charge it was started for; what it learned on the way out — a refusal, an
 * accepted charge — goes back to the list through its callbacks.
 */
import { useEffect, useRef, type JSX } from "react";

import type { CardChainLink } from "../method-capability";
import { NEW_CARD, type CardTokenizationConfig } from "../../../card";
import { useRefreshOnCartChanged } from "../cart-changed";
import { SubmittedState } from "../charge-states";
import type { CardRefusal, ChallengeScope } from "../card-outcome";
import { useCheckoutCopy } from "../copy-context";
import type { BuyerInfo, CheckoutOrder, CheckoutWalletType, OnCheckoutResolved } from "../types";
import { useCardSubmit } from "../card-submit";
import type { DebitAuthentication } from "../debit-charge";
import { declineBarsCard, isCardDataDecline, type CheckoutDecline } from "../decline";
import { useWalletCharge } from "../use-wallet-charge";

import type { ListCard } from "./use-list-state";
import { reportWalletRefusal, walletRefusal, type PaymentListWalletInputs, type WalletRefusalReason } from "./wallet-refusal";

/** A charge that came back refused or unresolved — what the list shows beside the card. */
export interface ListChargeFailure {
  message: string;
  code: string | null;
  /**
   * The card was refused (FUT-4401): how, and whether the order it went
   * against is closed — then the buyer's next attempt must go on a fresh one.
   */
  refusal?: CardRefusal;
}

interface RunnerCallbacks {
  /** Accepted, and now awaited — the list gives way to the wait. */
  onAccepted: () => void;
  /**
   * The accepted charge's bounded wait ran out with no answer (FUT-4401). The
   * caller takes the buyer to an ending that says so and offers a way on;
   * without it the wait's own "Verificar de novo" stays on screen.
   */
  onWaitElapsed?: () => void;
  /** Refused, unresolved, or never sent — back to the list, saying why (or not, for a dismissal). */
  onFailed: (failure: ListChargeFailure | null) => void;
}

/** Press "Pagar" once, as soon as the order's card key is in hand. */
function useFireOnce(ready: boolean, fire: () => void): void {
  const fired = useRef(false);
  const latest = useRef(fire);
  latest.current = fire;
  useEffect(() => {
    if (fired.current || !ready) return;
    fired.current = true;
    latest.current();
  }, [ready]);
}

/** The card, charged against the held order. Renders the wait once the charge is accepted. */
export function CardRun({
  order,
  buyer,
  card,
  config,
  chain,
  scope,
  onResolved,
  pollIntervalMs,
  onAccepted,
  onFailed,
  onWaitElapsed,
  debit,
}: RunnerCallbacks & {
  order: CheckoutOrder;
  buyer: BuyerInfo;
  card: ListCard;
  /** The debit row is the choice: authenticate, then charge as debit (FUT-3754). */
  debit?: DebitAuthentication;
  config: CardTokenizationConfig;
  chain: readonly CardChainLink[];
  scope: ChallengeScope;
  onResolved: OnCheckoutResolved;
  pollIntervalMs: number;
}): JSX.Element | null {
  const fieldCopy = useCheckoutCopy().card.fields;
  const usingNewCard = card.selection === NEW_CARD;
  const submit = useCardSubmit(
    order,
    buyer,
    config,
    onResolved,
    pollIntervalMs,
    {
      card: card.card,
      usingNewCard,
      selection: card.selection ?? NEW_CARD,
      saveCard: card.saveCard,
      // The button was only live with every field valid; re-checked here
      // because a submit that skipped it would tokenize garbage.
      validate: () => ({
        number: card.complete ? undefined : fieldCopy.numberInvalid,
      }),
      setFieldErrors: card.setFieldErrors,
      debit,
    },
    chain,
    scope,
  );
  useFireOnce(!submit.keyPending, () => void submit.handlePay());
  // Re-priced by the host when the server says the cart moved (FUT-1139).
  useRefreshOnCartChanged(submit.errorCode);
  const { error, errorCode, submitted, refusal, pollTimedOut } = submit;
  const latestCard = useRef(card);
  latestCard.current = card;
  useEffect(() => {
    if (!error) return;
    if (refusal) afterRefusal(latestCard.current, refusal.decline, fieldCopy.cvvRequired);
    onFailed({ message: error, code: errorCode, ...(refusal ? { refusal } : {}) });
  }, [error, errorCode, refusal, onFailed, fieldCopy]);
  useEffect(() => {
    if (submitted) onAccepted();
  }, [submitted, onAccepted]);
  useEffect(() => {
    if (submitted && pollTimedOut) onWaitElapsed?.();
  }, [submitted, pollTimedOut, onWaitElapsed]);
  return submitted ? <SubmittedState card={submit} /> : null;
}

/**
 * What a refusal leaves of the card (FUT-4401). One the same card may not
 * answer again (`declineBarsCard`) leaves nothing ready to resend: a typed
 * card keeps only its holder, a saved one is unselected (FUT-1145). Any other
 * keeps everything typed but the CVV, flagged with `cvvFlag` when the refusal
 * is about the card's data.
 */
function afterRefusal(card: ListCard, decline: CheckoutDecline, cvvFlag: string): void {
  const typed = card.selection === NEW_CARD;
  if (declineBarsCard(decline)) {
    if (!typed) return card.setSelection(null);
    card.setCard((current) => ({ ...current, number: "", expiry: "", cvv: "" }));
    return card.setFieldErrors({});
  }
  if (!typed) return;
  card.setCard((current) => ({ ...current, cvv: "" }));
  if (isCardDataDecline(decline)) card.setFieldErrors((current) => ({ ...current, cvv: cvvFlag }));
}

/**
 * A refusal a host can fix: its order answers no `amountDueCents`, and its
 * total is not what the sheet showed — the shape of a balance taken off the
 * charge that the order view does not report. Said once in development; the
 * buyer still gets the refusal.
 */
function warnMissingAmountDue(order: CheckoutOrder, sheetCents: number, type: CheckoutWalletType): void {
  const development = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";
  if (order.amountDueCents !== undefined || !development) return;
  const wallet = type === "APPLE_PAY" ? "Apple Pay" : "Google Pay";
  console.warn(
    `[payments-frontend] ${wallet} refused: the order costs ${order.totalCents} cents and the sheet showed ${sheetCents}. ` +
      "A host that takes a balance off the charge must answer CheckoutOrder.amountDueCents.",
  );
}

/** A wallet's sheet, opened inside the tap: its answer, the amount it showed, and how to close it. */
export interface WalletSheet {
  type: CheckoutWalletType;
  /** The sheet's answer: the wallet key, or `null` when the buyer closed it. */
  answer: Promise<string | null>;
  cents: number;
  /** Close the sheet with the charge's outcome — Apple's sheet waits for it; Google's closes itself. */
  complete?: (accepted: boolean) => void;
  /** A runner took the sheet: it, not the list, closes it. */
  claimed?: boolean;
}

/** The sentence for a wallet charge that could not go out. */
function useRefusedWords(type: CheckoutWalletType): string {
  const words = useCheckoutCopy().screens.wallet;
  return type === "APPLE_PAY" ? (words.applePay.paymentFailed ?? words.applePay.cannotComplete) : words.googlePay.cannotComplete;
}

/**
 * A wallet — Google Pay or Apple Pay (FUT-3685): the sheet was opened INSIDE
 * the buyer's tap, priced at `sheet.cents`, while the order was raised; its
 * key is charged against that order only if the order asks the provider for
 * what the sheet showed — its amount due, which a balance the host holds may
 * have made less than its total (R4). A closed sheet sends nothing more.
 *
 * Every refusal that never reaches the server — that amount check, a sheet
 * answer that rejected, a charge call that threw — is also told to the host
 * through `onWalletRefused` (FUT-6543); the buyer's copy is the same.
 */
export function WalletRun({
  order,
  buyer,
  sheet,
  scope,
  onResolved,
  pollIntervalMs,
  onAccepted,
  onFailed,
  onWalletRefused,
}: RunnerCallbacks & PaymentListWalletInputs & {
  order: CheckoutOrder;
  buyer: BuyerInfo;
  sheet: WalletSheet;
  scope: ChallengeScope;
  onResolved: OnCheckoutResolved;
  pollIntervalMs: number;
}): JSX.Element | null {
  const refusedWords = useRefusedWords(sheet.type);
  const wallet = useWalletCharge(order, buyer, onResolved, pollIntervalMs, scope);
  // Read when the sheet answers, seconds after the mount: the host's port as it is then.
  const report = useRef(onWalletRefused);
  report.current = onWalletRefused;
  useFireOnce(true, () => {
    sheet.claimed = true;
    const close = (accepted: boolean): void => {
      try {
        sheet.complete?.(accepted);
      } catch {
        // A sheet that cannot be told any more (Apple's, timed out) changes nothing here.
      }
    };
    // Said to the buyer as before, and told to the host (FUT-6543).
    const fail = (reason: WalletRefusalReason, error?: unknown): void => {
      reportWalletRefusal(report.current, walletRefusal(reason, { wallet: sheet.type, order, sheetCents: sheet.cents, error }));
      close(false);
      onFailed({ message: refusedWords, code: null });
    };
    sheet.answer.then(
      async (key) => {
        if (key === null) return onFailed(null);
        // The sheet showed one amount; never charge another under it.
        if ((order.amountDueCents ?? order.totalCents) !== sheet.cents) {
          warnMissingAmountDue(order, sheet.cents, sheet.type);
          return fail("amount_mismatch");
        }
        // Charged FIRST, then the sheet told: `complete?.(await …)` would skip
        // the charge itself for a sheet with nothing to complete (Google's).
        let accepted: boolean;
        try {
          accepted = await wallet.payWithKey(sheet.type, key);
        } catch (error) {
          return fail("pay_threw", error);
        }
        close(accepted);
      },
      (error: unknown) => fail("answer_rejected", error),
    ).catch(() => close(false));
  });
  const { error, errorCode, phase } = wallet;
  useEffect(() => {
    if (error) onFailed({ message: error, code: errorCode });
  }, [error, errorCode, onFailed]);
  useEffect(() => {
    if (phase === "polling") onAccepted();
  }, [phase, onAccepted]);
  return phase === "idle" ? null : <SubmittedState card={wallet} />;
}
