import { flushSync } from "react-dom";

import { NEW_CARD } from "../../../card";

import type { ListCard } from "./use-list-state";

/** The CPF block, wherever the list draws it. */
const CPF_BLOCK = '[data-testid="list-cpf"]';

/** The other details the chosen way to pay asks in the bar — the hand-off's "Celular" (FUT-7561). */
const ASKED_BLOCK = '[data-testid="list-bar-asked"]';

/**
 * What the buyer still has to type in the bar for a way to pay (FUT-7561): the
 * CPF first, then the details its chain asks besides — "Celular" for
 * InfinitePay — or nothing.
 */
export type BuyerPending = "cpf" | "asked" | null;

/**
 * Put the buyer in the CPF the choice they just made asks for (FUT-3995,
 * FUT-7528): the field the choice opens in the bar — drawn now, still inside
 * the tap's own handler, so a phone opens its keyboard — or the one a wallet
 * pressed without it opened there (FUT-7559). The block, words included, is scrolled into view only
 * when it is not already. The bar is the host's (or the computer's column), so
 * the field is looked for in the list first, then in its document.
 */
export function focusCpf(list: HTMLElement | null): void {
  focusBlock(list, CPF_BLOCK);
}

/**
 * Put the buyer in what the choice leaves to type in the bar (FUT-7561): the
 * CPF while it is pending ({@link focusCpf}), else the first empty field the
 * chain asks besides it — the "Celular" of a hand-off to InfinitePay.
 */
export function focusBuyer(list: HTMLElement | null, pending: BuyerPending): void {
  if (pending === "cpf") focusCpf(list);
  else if (pending === "asked") focusBlock(list, ASKED_BLOCK);
}

/** Focus the block's first empty field (else its first), drawn now; the block, words included, scrolled into view only when it is not already. */
function focusBlock(list: HTMLElement | null, selector: string): void {
  if (!list) return;
  flushSync(() => undefined);
  const block = list.querySelector<HTMLElement>(selector) ?? list.ownerDocument.querySelector<HTMLElement>(selector);
  const inputs = Array.from(block?.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])") ?? []);
  const input = inputs.find((field) => field.value.trim() === "") ?? inputs[0];
  if (!block || !input) return;
  input.focus({ preventScroll: true });
  // Absent where there is no layout (jsdom, a host's own tests): the focus alone.
  if (typeof block.scrollIntoView === "function") block.scrollIntoView({ block: "nearest" });
}

/**
 * Whether choosing this card row opens the fields of a new card to type
 * (FUT-7560): the debit row always does; the credit row does when there is no
 * saved card to open on — or, chosen again, while it shows the fields. The
 * card fields come first then, and the CPF in the bar last: the choice leaves
 * the focus where it was, and the CVV completed takes the buyer on
 * ({@link focusAfterCard}). A saved card, or a card the host's balance covers,
 * types nothing here, so the choice still goes to the CPF.
 */
export function typesNewCard(
  row: { method: string; funding?: "DEBIT" },
  card: Pick<ListCard, "saved" | "selection">,
  again: boolean,
  covered: boolean,
): boolean {
  if (row.method !== "CARD" || covered) return false;
  if (row.funding === "DEBIT") return true;
  return again ? card.selection === NEW_CARD : card.saved.length === 0;
}

/** The billing address a debit card still asks for (FUT-3754): its first empty field. */
function emptyAddressField(scope: HTMLElement): HTMLInputElement | undefined {
  const fields = scope.querySelectorAll<HTMLInputElement>('input[data-testid^="debit-address-"]');
  return Array.from(fields).find((field) => !field.disabled && field.value.trim() === "");
}

/** The pay button, wherever the list draws its bar (the host's, or the computer's column). */
const PAY_BUTTON = '[data-testid="list-pay"]';

/**
 * Put the buyer on "Pagar" once there is nothing left to type (FUT-7560): drawn
 * now, so a button the completed card just enabled takes the focus; a button
 * still disabled (an amount being priced) leaves the focus where it was. There
 * is no form here, so Enter in a field never charged; Enter on the button starts
 * the card's 5-second bar, whose Cancelar takes the focus at once.
 */
function focusPay(scope: HTMLElement): void {
  flushSync(() => undefined);
  const found = scope.querySelector<HTMLElement>(PAY_BUTTON) ?? scope.ownerDocument.querySelector<HTMLElement>(PAY_BUTTON);
  const button = found instanceof HTMLButtonElement ? found : found?.querySelector<HTMLButtonElement>("button");
  if (!button || button.disabled) return;
  button.focus({ preventScroll: true });
  if (typeof button.scrollIntoView === "function") button.scrollIntoView({ block: "nearest" });
}

/**
 * Where the focus goes once the card's last field, the CVV, is complete
 * (FUT-7560, owner's pick q3 A): the debit card's billing address while a
 * field of it is empty — it is still the card's — else what the bar still asks
 * ({@link focusBuyer}: the CPF, then the "Celular", FUT-7561), else "Pagar" — a
 * field typed or on file is not jumped back to. A refused card's CVV typed
 * again (FUT-4401) goes the same way.
 */
export function focusAfterCard(scope: HTMLElement | null, pending: BuyerPending): void {
  if (!scope) return;
  const address = emptyAddressField(scope);
  if (address) {
    address.focus();
    return;
  }
  if (pending) focusBuyer(scope, pending);
  else focusPay(scope);
}
