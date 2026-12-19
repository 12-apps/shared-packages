import type { Meta, StoryObj } from "@storybook/react-vite";

import { CART_CENTS, ON_FILE, ON_PAGE, SAVED, scene } from "./payment-list-scene";

/**
 * THE WALLETS AT THE TOP OF THE ONE LIST (FUT-3685, option B; FUT-7559).
 *
 * Above the rows: "PAGAMENTO RÁPIDO" — the ready wallets' buttons — and "ou
 * escolha como pagar" (C5, C6). No wallet ready, no block (E4); one ready, its
 * button alone (E5). The CPF is never at the top: a wallet tapped without the
 * CPF its provider needs opens the field in the bar, focused, says why, and
 * opens no sheet (FUT-7559); a door row is never held by it (R3). On a
 * computer, "Resumo do pedido" sits beside the step with the pay button (L4).
 *
 * Google's `pay.js` and Safari's `ApplePaySession` are faked per scene — a
 * real browser here has neither — so the buttons are stand-ins for the ones
 * Google and Apple draw.
 */
const meta: Meta = { title: "Checkout/Pagamento — wallets" };
export default meta;

const GOOGLE = { ...ON_PAGE, wallets: ["GOOGLE_PAY" as const], googlePayMerchantId: "MID_LOJA_1" };
const BOTH = { ...ON_PAGE, wallets: ["GOOGLE_PAY" as const, "APPLE_PAY" as const], googlePayMerchantId: "MID_LOJA_1" };
const NEW_BUYER = { taxIdOnFile: false, buyer: { name: "Ana Teste" } };
const RETURNING = { taxIdOnFile: true, buyer: ON_FILE };
const PRICED = { totalCents: CART_CENTS.before };

/** No wallet ready on this device: no heading, no buttons, no divider (E4) — the rows alone. */
export const NoWallet: StoryObj = scene({ chain: [BOTH], instruments: SAVED, amountCents: CART_CENTS.before }, RETURNING, PRICED);

/** Google Pay only: its button alone, full width (E5). */
export const GoogleOnly: StoryObj = scene({ chain: [GOOGLE], instruments: SAVED, amountCents: CART_CENTS.before }, RETURNING, { ...PRICED, googlePay: true });

/** Both wallets: Google and Apple, stacked on a phone (L3). */
export const BothWallets: StoryObj = scene(
  { chain: [BOTH], instruments: SAVED, amountCents: CART_CENTS.before },
  RETURNING,
  { ...PRICED, googlePay: true, applePay: true },
);

/**
 * A new buyer, no CPF: the wallets live and nothing at the top asks for it. A tap
 * opens the CPF in the bar, focused, with "O Google Pay espera o seu CPF ou CNPJ,
 * logo abaixo." under the wallets and no sheet (FUT-7559).
 */
export const CpfMissing: StoryObj = scene(
  { chain: [BOTH], amountCents: CART_CENTS.before },
  NEW_BUYER,
  { ...PRICED, googlePay: true, applePay: true },
);

/** A CPF on file: no field, the payer line — "Alterar" opens the CPF in the bar (E2). */
export const CpfOnFile: StoryObj = scene(
  { chain: [BOTH], instruments: SAVED, amountCents: CART_CENTS.before },
  RETURNING,
  { ...PRICED, googlePay: true, applePay: true },
);

/** Store credit pays R$ 5,00: the sheets and the button ask for the amount due, R$ 22,00 (E11, K3). */
export const StoreCredit: StoryObj = scene(
  { chain: [BOTH], instruments: SAVED, amountCents: CART_CENTS.before },
  RETURNING,
  { totalCents: 2200, amountDueLabel: "R$ 22,00", googlePay: true, applePay: true },
);

/** The computer: wallets side by side (L5), no CPF at the top, "Resumo do pedido" with the button (L4). */
export const Desktop: StoryObj = scene(
  { chain: [BOTH], amountCents: CART_CENTS.before },
  NEW_BUYER,
  { ...PRICED, googlePay: true, applePay: true, desktop: true },
);

/** The computer, a returning buyer with a saved card: the pay button lives in the column, no bar. */
export const DesktopReturning: StoryObj = scene(
  { chain: [BOTH], instruments: SAVED, amountCents: CART_CENTS.before },
  RETURNING,
  { ...PRICED, googlePay: true, applePay: true, desktop: true },
);
