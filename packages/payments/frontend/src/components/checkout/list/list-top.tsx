import { Box } from "@mui/material";
import { Suspense, useEffect, useState, type JSX, type ReactNode } from "react";

import { fieldSatisfied } from "../buyer-fields";
import type { BuyerInfo, CheckoutCustomerField, CheckoutProviderConfig, PaymentMethod } from "../types";

import type { ListChargeFailure } from "./charge-runners";
import { raisedMethod } from "./choice";
import type { BuyerPending } from "./focus-moves";
import { PartBoundary, deferredPart } from "./lazy-body";
import { cpfHolds } from "./top-cpf";
import type { CheckoutOnlineChoice, CheckoutPaymentList } from "./types";
import type { ListCapability } from "./use-capability";
import type { ListState } from "./use-list-state";

/**
 * The fields that hold the bar's button for the chosen online option, in the
 * order they are asked: the CPF when this method's chain needs it
 * (or a typed one is not valid), then the row's own (E3). `method` is `null`
 * for a door choice or none — a door row never needs the CPF (R3).
 */
export function gateFields(
  state: Pick<ListState, "top" | "asked">,
  buyer: BuyerInfo,
  config: CheckoutProviderConfig | null,
  method: PaymentMethod | null,
): CheckoutCustomerField[] {
  if (method === null || !state.top) return state.asked;
  return cpfHolds(state.top, buyer, config?.chain, method) ? [state.top, ...state.asked] : state.asked;
}

/**
 * Whether choosing the online option `choice` leaves the CPF to type
 * (FUT-3995, FUT-7528): the same hold `gateFields` puts on the bar's button — the
 * chain of the method it raises needs a CPF the buyer has not given, or the
 * one typed is not valid. `false` with no CPF to ask at all.
 */
function cpfAskedBy(
  state: Pick<ListState, "top">,
  buyer: BuyerInfo,
  config: CheckoutProviderConfig | null,
  offered: PaymentMethod[] | null,
  choice: CheckoutOnlineChoice,
): boolean {
  return cpfHolds(state.top, buyer, config?.chain, raisedMethod(choice, offered));
}

/**
 * What choosing the online option `choice` leaves to type in the bar
 * (FUT-7561): the CPF ({@link cpfAskedBy}) first, then a field its chain asks
 * besides that the buyer has not filled — "Celular" for InfinitePay — else
 * nothing, and the focus stays where it was.
 */
export function buyerPendingBy(
  state: Pick<ListState, "top" | "askedFor">,
  buyer: BuyerInfo,
  config: CheckoutProviderConfig | null,
  offered: PaymentMethod[] | null,
  choice: CheckoutOnlineChoice,
): BuyerPending {
  if (cpfAskedBy(state, buyer, config, offered, choice)) return "cpf";
  return state.askedFor(choice).some((field) => !fieldSatisfied(field, buyer[field.key])) ? "asked" : null;
}

/**
 * Why the wallet buttons cannot act yet, or `null`: the host's hold (a step
 * before this one is open), the host re-pricing the sheet. The CPF the
 * provider needs (E3) does not hold them: a press without it waits for it in
 * the bar ({@link walletNeedsCpf}, FUT-7559).
 */
export function walletsHeld(input: { list: CheckoutPaymentList; cap: ListCapability }): string | null {
  const { list, cap } = input;
  if (list.hold) return list.hold.reason;
  const priced = cap.wallets.every((wallet) => (wallet === "GOOGLE_PAY" ? cap.googlePay : cap.applePay) !== null);
  return priced ? null : (list.copy.reasons.repricing ?? list.copy.reasons.choose);
}

/**
 * Whether a wallet's press would raise a card order the chain cannot take yet
 * (E3, FUT-7559): PagBank asks the CPF on every wallet order, and the buyer has
 * not given one, or typed one that is not valid. The press then opens no sheet:
 * the wallet waits, with the field opened in the bar.
 */
export function walletNeedsCpf(
  state: Pick<ListState, "top">,
  buyer: BuyerInfo,
  config: CheckoutProviderConfig | null,
): boolean {
  return cpfHolds(state.top, buyer, config?.chain, "CARD");
}

/** What the top of the list reads, gathered by the face. */
export interface ListTopFacts {
  list: CheckoutPaymentList;
  cap: ListCapability;
}

/** What the top of the list is handed by the face. */
export interface ListTopInput {
  props: ListTopFacts;
  held: string | null;
  /** A wallet waits for the CPF in the bar: the line said under the buttons (FUT-7559). */
  waiting: string | null;
  /** The last wallet charge's refusal, said under the buttons. */
  failure: ListChargeFailure | null;
  onGoogle: () => void;
  onApple: () => void;
  /** Whether the rows under the top have been drawn yet — set by the face once they are. */
  rowsShown?: { readonly current: boolean };
}

/** The top's chunk (FUT-3711): `ListTop` draws it; the step preloads it (`TopPart.Preload`). */
export const TopPart = deferredPart<ListTopInput>(async () => (await import("./list-top-body")).ListTopBody);

/**
 * The top of Pagamento (FUT-3685): the "PAGAMENTO RÁPIDO" block (C5, C6) above
 * the rows. The CPF the wallets need is asked in the bar (FUT-7559); a list that
 * offers no wallet ready has no top.
 *
 * Only the decision to draw it is here; what it draws is a chunk of its own
 * (FUT-3711), so a checkout with no wallet ready never parses it. The step starts that chunk as soon as it mounts
 * (`TopPart.Preload`). A top drawn with the list's first rows SUSPENDS to the
 * boundary the face puts around the top AND the rows (`ChoiceList`): the two
 * land together, so no row is pushed down under a finger. A top that appears
 * once the rows are drawn suspends on its own and never hides them. A chunk that
 * fails is caught here — the rows stay, nothing is drawn in the top's place,
 * and it is tried once more. What the CPF holds — the pay button, the wallets'
 * press — is decided in this file (`gateFields`, `walletNeedsCpf`), so the hold
 * is in force whether or not the field is on screen.
 */
export function ListTop(input: ListTopInput): JSX.Element | null {
  // A top holds the ready wallets only; with none ready there is no top.
  if (input.props.cap.wallets.length === 0) return null;
  return <TopWithRetry {...input} />;
}

/**
 * The top behind its own boundary: a failed chunk draws nothing there, then is
 * tried once more. A top that first appears AFTER the rows are on screen — a
 * wallet that turned ready — also suspends on its
 * own (nothing drawn while it loads), so it can never hide rows already drawn.
 * Decided once, when the top mounts: a boundary that came and went would
 * remount what is under it.
 */
function TopWithRetry(input: ListTopInput): JSX.Element {
  const forget = TopPart.useForget();
  const [late] = useState(() => input.rowsShown?.current === true);
  const top = <DeferredTop {...input} />;
  return (
    <PartBoundary fallback={null} retry={forget}>
      {late ? <Suspense fallback={<TopLoading />}>{top}</Suspense> : top}
    </PartBoundary>
  );
}

/** The top's chunk, asked of the host's loader only once there is a top to draw. */
function DeferredTop(input: ListTopInput): JSX.Element {
  const Body = TopPart.usePart();
  return <Body {...input} />;
}

/**
 * What the top and the rows show while the top's chunk is on its way: nothing
 * — an undrawn `list-top-loading` marker a test can wait on (`display: none`
 * takes no row and no gap). The bar under them is not inside the boundary, so
 * its button keeps its place and its hold.
 */
function TopLoading(): JSX.Element {
  return <Box data-testid="list-top-loading" sx={{ display: "none" }} />;
}

/** Marks the rows as drawn once they commit — a top appearing after that suspends on its own. */
function RowsShown({ into }: { into: { current: boolean } }): null {
  useEffect(() => {
    into.current = true;
  }, [into]);
  return null;
}

/**
 * The top and the rows under ONE boundary (FUT-3711): a top drawn with the
 * first rows lands with them, so its chunk never pushes a row down. Once the
 * rows have committed, `rowsShown` says so, and a top that appears later
 * suspends on its own instead (`TopWithRetry`). `drawn` is false while the
 * list holds its rows back for the saved cards (FUT-3849): the placeholder
 * committing is not the rows committing.
 */
export function TopAndRows({
  rowsShown,
  drawn,
  children,
}: {
  rowsShown: { current: boolean };
  drawn: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <Suspense fallback={<TopLoading />}>
      {children}
      {drawn ? <RowsShown into={rowsShown} /> : null}
    </Suspense>
  );
}
