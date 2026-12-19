/**
 * The CPF asked ONCE in the Pagamento step (FUT-3685, contract E1, E2, E3, R2,
 * R3) — in the bar, next to the button it holds, for the chosen way to pay
 * (FUT-7528, {@link cpfInBar}); at the top only while a wallet is offered.
 *
 * PagBank charges a wallet as a card and requires the buyer's tax id on every
 * order, and neither wallet's sheet can supply one. So the CPF cannot wait
 * inside the chosen row any more: a wallet button is pressed with no row
 * chosen at all. It is asked above the wallets, when ANY way to pay the list
 * offers online needs it under the chain rule (FUT-526) — the union over the
 * offered methods, never the chosen row (R2) — and it gates the online ways to
 * pay only: a door row never needs it (R3).
 *
 * Every other field a method asks for (the hand-off provider's mobile, K4)
 * stays inside its own row.
 */
import { buyerFieldsFor, fieldSatisfied } from "../buyer-fields";
import { cardHead } from "../method-capability";
import type { BuyerInfo, CheckoutChainLink, CheckoutCustomerField, CheckoutProviderConfig, PaymentMethod } from "../types";

/** Whether a field asks for the buyer's CPF. */
export function isTaxId(field: Pick<CheckoutCustomerField, "key">): boolean {
  return field.key === "taxId";
}

/** The required CPF the chain asks for under any of `methods`, or `null` when none does. */
function requiredTaxId(
  chain: readonly CheckoutChainLink[] | undefined,
  methods: readonly PaymentMethod[],
): CheckoutCustomerField | null {
  for (const method of methods) {
    const field = buyerFieldsFor(chain, method).find((candidate) => isTaxId(candidate) && candidate.required);
    if (field) return field;
  }
  return null;
}

/**
 * The CPF field the top of Pagamento shows, or `null` for none (E1, E2).
 *
 *  - Decided against what the buyer ARRIVED with, never what they are typing,
 *    so the field does not vanish under their thumb as it completes.
 *  - A buyer with a CPF on file sees no field — until they press "Alterar" on
 *    the payer line (`revealed`, E2 → E1). That field opens holding the CPF
 *    the host passed (masked, editable) and is OPTIONAL: empty means "keep the
 *    CPF the store holds" — a host that does not pass it (the field opens
 *    empty) must not strand the buyer — and only a non-empty CPF that is not
 *    valid holds the online ways to pay, with the reason (E3, K6). "Manter o
 *    CPF salvo" closes it again.
 */
export function topCpfField(input: {
  chain: readonly CheckoutChainLink[] | undefined;
  /** Every online method the list offers, wallets included (they raise a CARD order). */
  methods: readonly PaymentMethod[];
  arrivedWith: BuyerInfo | undefined;
  taxIdOnFile: boolean;
  revealed: boolean;
}): CheckoutCustomerField | null {
  const field = requiredTaxId(input.chain, input.methods);
  if (!field) return null;
  if (input.taxIdOnFile) return input.revealed ? { ...field, required: false } : null;
  if (fieldSatisfied(field, input.arrivedWith?.taxId)) return null;
  return field;
}

/**
 * Whether the list MAY draw a top: a wallet ready, or one the chain head
 * DECLARES (readiness — pay.js, the device, the host's price — arrives after
 * the first render). Only for preloading the top's chunk: the CPF block is
 * placed by the READY wallets ({@link cpfAtTop}), since a declared wallet that
 * never turns ready is not offered (FUT-7528 round 2).
 */
export function walletsInPlay(readyWallets: number, config: CheckoutProviderConfig | null): boolean {
  return readyWallets > 0 || (cardHead(config)?.wallets?.length ?? 0) > 0;
}

/**
 * Whether the CPF block sits at the top, beside the wallets: only while a
 * wallet is READY, and never while the bar draws the block (`pinnedInBar`) —
 * a wallet turning ready after a way to pay was chosen does not move the field,
 * its value or the focus from the bar to the top under the buyer's finger
 * (FUT-7528 rounds 1 and 2). Once the bar stops drawing it, the top does
 * again (round 3).
 */
export function cpfAtTop(readyWallets: number, pinnedInBar: boolean): boolean {
  return readyWallets > 0 && !pinnedInBar;
}

/**
 * Whether the CPF block is drawn in the bar, right above the button it holds
 * (FUT-7528, owner's pick q1 A), rather than at the top of Pagamento.
 *
 *  - While a wallet is offered the block stays at the top, above the wallets
 *    it holds too (interim: FUT-7559 moves the wallets' CPF to the bar).
 *  - A door choice never asks for it (R3).
 *  - Opened by "Alterar" on the payer line, it takes the payer line's place.
 *  - Otherwise only for the CHOSEN online method whose chain requires it — or
 *    once the buyer typed one, which goes out with any online payment and so
 *    stays in sight while it is not valid. Nothing chosen: no field.
 */
export function cpfInBar(input: {
  top: CheckoutCustomerField | null;
  buyer: BuyerInfo;
  chain: readonly CheckoutChainLink[] | undefined;
  /** The method the chosen online option raises; `null` for a door choice or none. */
  method: PaymentMethod | null;
  door: boolean;
  revealed: boolean;
  walletsOffered: boolean;
}): boolean {
  if (!input.top || input.walletsOffered || input.door) return false;
  if (input.revealed) return true;
  if (input.method === null) return false;
  const typed = (input.buyer.taxId ?? "").trim() !== "";
  return typed || requiredTaxId(input.chain, [input.method]) !== null;
}

/**
 * Whether the top CPF holds a payment raised with `method`: the method's own
 * chain needs it and it is not satisfied — or the buyer typed one that is not
 * valid, which would go out with any online payment.
 */
export function cpfHolds(
  top: CheckoutCustomerField | null,
  buyer: BuyerInfo,
  chain: readonly CheckoutChainLink[] | undefined,
  method: PaymentMethod,
): boolean {
  if (!top || fieldSatisfied(top, buyer.taxId)) return false;
  const typed = (buyer.taxId ?? "").trim() !== "";
  return typed || requiredTaxId(chain, [method]) !== null;
}

/**
 * The provider the hint names — "o PagBank pede para pagar pelo app" (T3): the
 * first chain member that asks for the CPF under one of `methods` (or declares
 * nothing, which reads as asking for it), else the chain head. `null` when the
 * member published no name.
 */
export function cpfProvider(
  chain: readonly CheckoutChainLink[] | undefined,
  methods: readonly PaymentMethod[],
): string | null {
  const asks = (link: CheckoutChainLink): boolean =>
    link.customerSchema === undefined || requiredTaxId([link], methods) !== null;
  const link = chain?.find(asks) ?? chain?.[0];
  return link?.displayName?.trim() || null;
}
