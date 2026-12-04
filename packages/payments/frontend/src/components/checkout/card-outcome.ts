import { parkedBasket, type CheckoutBasketIdentity } from "./basket";
import { declineBarsCard, declineKeepsOrder, type CheckoutDecline, type CheckoutDeclineReason } from "./decline";
import { rememberHostedOrder } from "./hosted-return";
import type { CheckoutNavigate } from "./navigate-context";
import type { SettlingCopy } from "./screens-copy";
import type { ChargeOutcome, CheckoutOrder, OnCheckoutResolved } from "./types";

/**
 * WHAT HAPPENS TO A CHARGE'S ANSWER — the two endings a card submit can have
 * that are not "keep polling".
 *
 * Split out of `./card-submit.ts`, which is at its size ceiling. Both
 * halves are about the same moment: the provider has answered, and the buyer
 * is either being sent somewhere or being told something.
 */

/** Whose store and which basket a challenge's parked order belongs to. */
export interface ChallengeScope {
  tenantSlug?: string;
  basket?: CheckoutBasketIdentity;
}

/**
 * Hand the buyer to the provider's authentication page (FUT-698) — Stripe's
 * redirect-based 3-D Secure. Park the order and navigate, the same trip a
 * redirect provider's link takes (FUT-556): the return lands back on this
 * checkout route, where the hosted-resume machinery polls the parked order.
 *
 * IT PARKS WITH THE SAME FACTS the other hand-off does, and that is a fix
 * rather than a tidy-up: this call site named neither the store nor the basket,
 * and both absences are read as "no opinion" by the resume — `belongsHere`
 * passes an entry with no slug at ANY store, and the basket rule passes an
 * entry with no basket against ANY basket. So a 3-D Secure challenge the buyer
 * abandoned was exempt from both the multi-tenant scoping (FUT-556) and the
 * basket binding (FUT-1213): it resumed over whatever checkout mounted next.
 */
export function handOverToChallenge(
  order: CheckoutOrder,
  url: string,
  navigate: CheckoutNavigate,
  scope: ChallengeScope = {},
): void {
  // PARK FIRST. The navigation may not come back to a live SPA at all, and a
  // return trip that finds nothing parked lands the buyer on a blank
  // confirmation after they have paid.
  // Parked on EVERY mount, one that keeps out of the slot included
  // (`./hosted-parking`): the return trip lands on the host's checkout route.
  const basket = parkedBasket(scope.basket);
  rememberHostedOrder(order, {
    ...(scope.tenantSlug ? { tenantSlug: scope.tenantSlug } : {}),
    ...(basket === undefined ? {} : { basket }),
    handoff: true,
  });
  navigate(url);
}

/**
 * The refusal a charge answer carries, or nothing (FUT-1145).
 *
 * `undefined` for an outcome with neither field — an older server, a provider
 * whose adapter classifies nothing — so the caller makes the same one-argument
 * call it always did and every screen below behaves exactly as before.
 */
function declineOf(outcome: ChargeOutcome): CheckoutDecline | undefined {
  const reason = outcome.declineReason;
  const retriable = outcome.retriable;
  if (reason === undefined && retriable === undefined) return undefined;
  return {
    ...(reason === undefined ? {} : { reason }),
    ...(retriable === undefined ? {} : { retriable }),
  };
}

/**
 * Bubble a terminal status up, carrying the refusal when there is one.
 *
 * Called with ONE argument when the server said nothing new, so a host on an
 * older mount produces exactly the call it always did.
 */
export function reportResolved(outcome: ChargeOutcome, onResolved: OnCheckoutResolved): void {
  const refusal = declineOf(outcome);
  if (refusal) onResolved(outcome.status, refusal);
  else onResolved(outcome.status);
}

/** The machine code a refused card's failure carries beside the card (FUT-4401). */
export const CARD_DECLINED_CODE = "CARD_DECLINED";

/**
 * A card refusal, as the screen beside the card form shows it (FUT-4401): the
 * classification the server sent (empty when it sent none, and always empty
 * for a refusal the status poll found), and whether the order it was charged
 * against is closed — then the buyer's next attempt goes on a fresh one.
 */
export interface CardRefusal {
  decline: CheckoutDecline;
  orderClosed: boolean;
}

/** A refusal from the charge's own answer, or from a poll that found the order FAILED. */
export function cardRefusalOf(outcome: Pick<ChargeOutcome, "declineReason" | "retriable"> = {}): CardRefusal {
  const decline = declineOf({ status: "FAILED", ...outcome }) ?? {};
  return { decline, orderClosed: !declineKeepsOrder(decline) };
}

/**
 * The refusal of a charge the server answered with an ERROR envelope carrying a
 * classified decline (FUT-6219): a `CARD_DECLINED` code with its reason. Any
 * other failure, or one with no reason, is not one — the caller shows the
 * server's own message as before.
 */
export function thrownRefusalOf(failure: { code?: string; declineReason?: CheckoutDeclineReason }): CardRefusal | undefined {
  if (failure.code !== CARD_DECLINED_CODE || !failure.declineReason) return undefined;
  // The server recorded no card outcome for a thrown decline, so it never closed
  // the order: the next attempt goes against the SAME one, whatever the reason.
  return { ...cardRefusalOf({ declineReason: failure.declineReason }), orderClosed: false };
}

/** Reasons whose own sentence already sends the buyer to another card or way to pay. */
const SAYS_ANOTHER_CARD: readonly CheckoutDeclineReason[] = ["INSUFFICIENT_FUNDS", "CARD_DECLINED", "FRAUD_SUSPECTED"];

/** The pack's words for this reason — but never "try again" for a card that may not go again (FUT-4401). */
function reasonWords(words: SettlingCopy["declined"], decline: CheckoutDecline): string | undefined {
  const { reason } = decline;
  if (declineBarsCard(decline) && !(reason && SAYS_ANOTHER_CARD.includes(reason))) return words?.anotherCard;
  return reason ? words?.byReason?.[reason] : undefined;
}

/**
 * The sentence beside the card: the pack's words for this reason, else its
 * generic refusal, else the alert's own title alone — a pack written before
 * FUT-4401 has neither, and still says the card did not pay.
 */
export function refusalSentence(copy: SettlingCopy, decline: CheckoutDecline): string {
  const words = copy.declined;
  return reasonWords(words, decline) ?? words?.generic ?? copy.cannotPay;
}
