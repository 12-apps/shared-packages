import type { ActivationStepCopy } from './activation/screens/copy';
import { EN_US_ACTIVATION_STEP_COPY } from './activation/screens/copy-en-US';
import { PT_BR_ACTIVATION_STEP_COPY } from './activation/screens/copy-pt-BR';
import type { CardCopy } from './card/copy';
import { EN_US_CARD_COPY } from './card/en-US';
import { PT_BR_CARD_COPY } from './card/pt-BR';
import type { CheckoutCopy } from './components/checkout/copy-context';
import {
  EN_US_CHECKOUT_COPY,
  EN_US_CHECKOUT_VIEW_COPY,
  EN_US_PAYMENT_STATUS_COPY,
} from './components/checkout/en-US';
import {
  PT_BR_CHECKOUT_COPY,
  PT_BR_CHECKOUT_VIEW_COPY,
  PT_BR_PAYMENT_STATUS_COPY,
} from './components/checkout/pt-BR';
import { EN_US_CHECKOUT_SCREENS_COPY } from './components/checkout/screens-en-US';
import type { CheckoutScreensCopy } from './components/checkout/screens-copy';
import { PT_BR_CHECKOUT_SCREENS_COPY } from './components/checkout/screens-pt-BR';
import { EN_US_PAYMENT_LIST_COPY } from './components/checkout/list/en-US';
import { PT_BR_PAYMENT_LIST_COPY } from './components/checkout/list/pt-BR';
import { EN_US_PIX_BANK_COPY } from './components/checkout/list/bank-en-US';
import { PT_BR_PIX_BANK_COPY } from './components/checkout/list/bank-pt-BR';
import type { PaymentListCopy, PixBankCopy } from './components/checkout/list/types';
import type { CheckoutViewCopy, PaymentStatusCopy } from './components/checkout/view-copy';
import type { PlatformHomologacaoCopy } from './components/platform/copy';
import { EN_US_PLATFORM_HOMOLOGACAO_COPY } from './components/platform/en-US';
import { PT_BR_PLATFORM_HOMOLOGACAO_COPY } from './components/platform/pt-BR';
import { EN_US_PAYMENTS_SETTINGS_COPY } from './components/settings-en-US';
import type { LiveSandboxCopy, PaymentsSettingsCopy } from './components/settings-copy';
import { PT_BR_PAYMENTS_SETTINGS_COPY } from './components/settings-pt-BR';
import type { TenderSplitCopy } from './tender-split/copy';
import { EN_US_TENDER_SPLIT_COPY } from './tender-split/en-US';
import { PT_BR_TENDER_SPLIT_COPY } from './tender-split/pt-BR';

/**
 * Every surface this half renders, in both languages, keyed by tag.
 *
 * The two AUDIENCES here are worth keeping apart when a host wires them: the
 * checkout packs are read by a SHOPPER mid-purchase and the settings and
 * homologação packs by the store's OPERATOR. A store whose owner reads English
 * and whose buyers read Portuguese is the ordinary case, not an edge one, so
 * these resolve from different preferences rather than one.
 *
 * `LocalePack` is declared here rather than imported, and in this package that
 * is not merely a preference: `payments/no-host-imports` forbids
 * `packages/payments/**` from importing a sibling workspace package at all.
 */
type LocalePack<T> = { readonly 'pt-BR': T; readonly 'en-US': T };

/**
 * Step 3's words (FUT-764). `createActivationStep` still REQUIRES its copy and
 * reads nothing from here — a host that wants these names them, which is the
 * distinction between a pack and a default. They arrived from the first
 * adopting host, where they had outlived the screen they belonged to.
 */
export const ACTIVATION_STEP_COPY = {
  'pt-BR': PT_BR_ACTIVATION_STEP_COPY,
  'en-US': EN_US_ACTIVATION_STEP_COPY,
} as const satisfies LocalePack<ActivationStepCopy>;

/**
 * `TenderSplit`'s words (`./tender-split`) — read by the OPERATOR recording
 * money taken in person, so they resolve from the operator's preference.
 */
export const TENDER_SPLIT_COPY = {
  'pt-BR': PT_BR_TENDER_SPLIT_COPY,
  'en-US': EN_US_TENDER_SPLIT_COPY,
} as const satisfies LocalePack<TenderSplitCopy>;

export const CARD_COPY = {
  'pt-BR': PT_BR_CARD_COPY,
  'en-US': EN_US_CARD_COPY,
} as const satisfies LocalePack<CardCopy>;

export const CHECKOUT_SCREENS_COPY = {
  'pt-BR': PT_BR_CHECKOUT_SCREENS_COPY,
  'en-US': EN_US_CHECKOUT_SCREENS_COPY,
} as const satisfies LocalePack<CheckoutScreensCopy>;

/**
 * The one-list Pagamento step's words (FUT-3591) — `CheckoutFlowProps.paymentList.copy`.
 * Read by the SHOPPER, like every checkout pack.
 */
export const PAYMENT_LIST_COPY = {
  'pt-BR': PT_BR_PAYMENT_LIST_COPY,
  'en-US': EN_US_PAYMENT_LIST_COPY,
} as const satisfies LocalePack<PaymentListCopy>;

/**
 * The Pix-to-bank flow's words (FUT-3612) — `CheckoutFlowProps.paymentList.pixBank.copy`.
 * Read by the SHOPPER.
 */
export const PIX_BANK_COPY = {
  'pt-BR': PT_BR_PIX_BANK_COPY,
  'en-US': EN_US_PIX_BANK_COPY,
} as const satisfies LocalePack<PixBankCopy>;

export const CHECKOUT_COPY = {
  'pt-BR': PT_BR_CHECKOUT_COPY,
  'en-US': EN_US_CHECKOUT_COPY,
} as const satisfies LocalePack<CheckoutCopy>;

export const CHECKOUT_VIEW_COPY = {
  'pt-BR': PT_BR_CHECKOUT_VIEW_COPY,
  'en-US': EN_US_CHECKOUT_VIEW_COPY,
} as const satisfies LocalePack<CheckoutViewCopy>;

export const PAYMENT_STATUS_COPY = {
  'pt-BR': PT_BR_PAYMENT_STATUS_COPY,
  'en-US': EN_US_PAYMENT_STATUS_COPY,
} as const satisfies LocalePack<PaymentStatusCopy>;

export const PAYMENTS_SETTINGS_COPY = {
  'pt-BR': PT_BR_PAYMENTS_SETTINGS_COPY,
  'en-US': EN_US_PAYMENTS_SETTINGS_COPY,
} as const satisfies LocalePack<PaymentsSettingsCopy>;

/**
 * The settings packs with a host's OWN words for a refused sandbox over the
 * neutral ones, locale by locale (FUT-4432). The package's sentences name no
 * host noun and quote no host screen; a host that calls its catalogue
 * something, or whose storefront says a particular thing to the buyer, states
 * those two or three words here instead of re-spelling the whole pack.
 */
export function withLiveSandboxWords(words: {
  readonly [L in keyof typeof PAYMENTS_SETTINGS_COPY]: { readonly liveSandbox: Partial<LiveSandboxCopy> };
}): LocalePack<PaymentsSettingsCopy> {
  const merged = (locale: keyof typeof PAYMENTS_SETTINGS_COPY): PaymentsSettingsCopy => {
    const pack = PAYMENTS_SETTINGS_COPY[locale];
    return { ...pack, liveSandbox: { ...pack.liveSandbox!, ...words[locale].liveSandbox } };
  };
  return { 'pt-BR': merged('pt-BR'), 'en-US': merged('en-US') };
}

export const PLATFORM_HOMOLOGACAO_COPY = {
  'pt-BR': PT_BR_PLATFORM_HOMOLOGACAO_COPY,
  'en-US': EN_US_PLATFORM_HOMOLOGACAO_COPY,
} as const satisfies LocalePack<PlatformHomologacaoCopy>;

/**
 * The en-US packs are published from HERE rather than from the root barrel,
 * which is at its 400-line budget. That is a happier arrangement than it
 * sounds: `@12-apps/payments-frontend/locales` is now the one subpath that
 * holds everything about language — the per-locale packs and the records that
 * key them — while the root keeps exporting the pt-BR names it always has, so
 * no existing import moves.
 */
export { EN_US_ACTIVATION_STEP_COPY } from './activation/screens/copy-en-US';
export { EN_US_CARD_COPY } from './card/en-US';
export {
  EN_US_CHECKOUT_COPY,
  EN_US_CHECKOUT_VIEW_COPY,
  EN_US_PAYMENT_STATUS_COPY,
  EN_US_SHORT_PAYMENT_COPY,
} from './components/checkout/en-US';
export { EN_US_CHECKOUT_SCREENS_COPY } from './components/checkout/screens-en-US';
export { EN_US_PAYMENT_LIST_COPY } from './components/checkout/list/en-US';
export { EN_US_PAYMENTS_SETTINGS_COPY } from './components/settings-en-US';
export { EN_US_PLATFORM_HOMOLOGACAO_COPY } from './components/platform/en-US';
export { EN_US_TENDER_SPLIT_COPY } from './tender-split/en-US';
