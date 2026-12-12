import type { ReactNode } from "react";

import type { CheckoutSummaryLine } from "../payment-summary";

/**
 * What the "Resumo do pedido" column draws beyond the cart: a balance the host
 * holds paying part of it (FUT-3711), and the host's own lines (FUT-3692).
 * Kept apart from `./types` only for that file's length; both are part of
 * `CheckoutPaymentList` / `PaymentListCopy`.
 */
export interface PaymentListCredit {
  /**
   * The balance that pays part of the cart, as the host words and formats it
   * — `{ label: "Crédito da loja", amountLabel: "− R$ 5,00" }`. With
   * `amountDueLabel`, the computer's "Resumo do pedido" column draws it under
   * "Total", then "A pagar" (`copy.amountDue`) and the amount due, so Total −
   * credit reads as what the button charges — while an ONLINE option is
   * chosen. With `appliesAtDoor`, a DOOR option draws them too (the phone's
   * "Resumo do pedido" sheet follows), the amount due being that option's
   * `totalLabel`, else `amountDueLabel`. Without it, a door option or no
   * choice charges the cart's total, so "Total" stands alone. Absent ⇒
   * "Total" alone.
   */
  credit?: {
    label: string;
    amountLabel: string;
    /**
     * Opt in to the credit rows under a DOOR option (cash, the courier's card
     * machine, the waiter), for a host whose balance pays part of a door order
     * too (FUT-3582). Default `false`: the rows are drawn for online only.
     *
     * With `true`, EVERY door option MUST carry `totalLabel`: the net door
     * remainder, the figure its button names too. A door option's method
     * `price` is ignored by the row, and `amountDueLabel` plus
     * `copy.amountDue` are still required for the rows to draw.
     */
    appliesAtDoor?: boolean;
  };
}

/** The lines the computer's "Resumo do pedido" column draws above "Total". */
export interface PaymentListSummary {
  /**
   * The host's lines for the "Resumo do pedido" column — quantity, name and
   * the host's formatted total — drawn above "Total" in place of `cart.lines`.
   *
   * Read ONLY beside a READY total (`settlement`, a comanda's conta), where
   * the cart is not what is being paid and its lines are not drawn; a cart
   * checkout keeps `cart.lines` and ignores this. The computer's column, and on
   * a phone the "Resumo do pedido" sheet the bar's line opens (FUT-589), draw
   * them. "Total" is never computed from them: it is the
   * ready total. A gap between the two (a taxa de serviço) is the host's to
   * show through `cart.discountLines`, which a ready total still draws.
   */
  lines?: CheckoutSummaryLine[];
  /**
   * The host's own rows, drawn immediately under "Total" (and above the credit
   * rows) in the computer's "Resumo do pedido" column and in the phone's
   * summary sheet. Words and figures are the host's; the package computes
   * nothing from it. Absent ⇒ the summary is drawn as before, nothing added.
   */
  afterTotal?: ReactNode;
}

/** The words of the column's credit rows (FUT-3711). */
export interface PaymentListCreditCopy {
  /**
   * "A pagar" — the row under "Total" in the computer's "Resumo do pedido"
   * column, after the host's `credit` row, naming `amountDueLabel`. Absent ⇒
   * neither row is drawn.
   */
  amountDue?: string;
}
