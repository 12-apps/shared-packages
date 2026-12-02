import type { ApplePayIdentityPort, ApplePayMerchantIdentity } from '../apple-pay/types';
import { mintBrowserKey } from '../config/browser-key';
import type { ProviderConfigStore } from '../config/types';
import { declaredWallets, type ClientProviderConfig } from '../core/client-view';
import type { PaymentsGateway } from '../core/gateway';
import type { CredentialStore } from '../core/ports';
import type { ProviderRegistry } from '../core/registry';
import type { MerchantRef, PaymentMethodKind, WalletType } from '../core/types';

import type { BrowserKeyPort, BuyerCheckoutConfig, BuyerProviderLink } from './types';

/**
 * THE BUYER-SAFE PROTOCOL READ (FUT-697 / FUT-563).
 *
 * A checkout can only speak a provider's protocol when it knows WHICH providers
 * are enabled, HOW each tokenizes, and with WHAT key. Before a host answered
 * that, the card path assumed one vendor: a merchant on any other got a
 * foreign-resolved `null` key and the mock tokenizer minted a fake token that
 * entered a real charge.
 *
 * It answers the whole enabled CHAIN, not one active provider. A card
 * instrument is bound to the provider that minted it, so a checkout told only
 * about the head produces something the rest of the chain cannot read and the
 * walk skips them rather than send it. Describing every entry is what makes the
 * buyer's card survive the first provider failing.
 *
 * The head fields are DERIVED from `chain[0]` rather than resolved separately,
 * so "the active provider" can never disagree with "the first provider a charge
 * will be attempted on" — they are the same row read once.
 */

export interface CheckoutConfigDeps {
  gateway: PaymentsGateway;
  credentials: CredentialStore;
  /**
   * The stub flag on a stored connection, for `mockTokenization` — and where a
   * minted browser key is cached, which is the only write.
   */
  connections: Pick<ProviderConfigStore, 'get' | 'save'>;
  /**
   * The adapters this deployment routes to, so a key-less connection can be
   * backfilled from its own `browserKey` capability. Omit it and a host must
   * supply `browserKey` below or go without the backfill.
   */
  providers?: ProviderRegistry;
  /** Override the capability — see {@link backfillKey}. */
  browserKey?: BrowserKeyPort;
  /**
   * Where the Apple Pay merchant identity comes from (FUT-3686). Without one —
   * the port omitted, or answering `null` — no entry declares `APPLE_PAY`
   * unless its connection is a stub. See {@link applePayConfigured}.
   */
  applePay?: ApplePayIdentityPort;
  /**
   * The platform's Google merchant id (Google Pay & Wallet Console), which
   * Google requires in PRODUCTION. Stamped onto every entry that publishes
   * Google Pay parameters; omit it and a production checkout draws no Google
   * Pay button, since its sheet would refuse the request.
   */
  googlePayMerchant?: { merchantId: string; merchantName?: string } | null;
  /**
   * Whether the PLATFORM may offer a wallet to buyers yet (FUT-4400): Google
   * approves a production Google Pay integration, Apple a merchant, and until
   * then a button whose sheet cannot produce a chargeable token is a dead end.
   * While it answers `false` for a wallet, every chain entry drops it from
   * `wallets`, and Google Pay's parameters are nulled. Asked at most once per
   * wallet per config read, and FAILS CLOSED: a read that throws hides the
   * wallet. Omit the port and the adapters' declarations stand as they are.
   *
   * Deliberately NOT an adapter capability: the homologação evidence run builds
   * its own wallet config from the adapter, and must keep minting TEST tokens
   * while the platform is still waiting for its approval.
   */
  walletApproval?: WalletApprovalPort;
}

/** Whether the platform may offer this wallet to buyers (see `CheckoutConfigDeps.walletApproval`). */
export type WalletApprovalPort = (wallet: WalletType) => boolean | Promise<boolean>;

const NO_PROVIDER: BuyerCheckoutConfig = {
  provider: null,
  tokenization: null,
  publicKey: null,
  mockTokenization: false,
  methods: [],
  chain: [],
};

/**
 * The union of the chain's declared methods, in first-seen (failover) order.
 * The gateway stamps each entry's `methods` from its adapter's capability
 * table, so this never asks an adapter a second question it could answer
 * differently.
 */
function chainMethods(
  chain: readonly { methods: readonly PaymentMethodKind[] }[],
): PaymentMethodKind[] {
  return [...new Set(chain.flatMap((entry) => [...entry.methods]))];
}

/**
 * Lazily re-mint a key-less connection's PUBLIC browser key.
 *
 * ASKED OF THE CAPABILITY, NEVER OF THE NAME. The host's version of this was
 * `entry.provider === "pagbank"` — the last provider-name check on the checkout
 * path — and it is the one thing that made this module unportable. The question
 * this module is entitled to ask is "does this connection tokenize with a
 * PUBLIC_KEY, and is it not a stub"; WHICH vendors can mint one is the
 * ADAPTER's `browserKey` capability, and adapters that cannot simply omit it.
 *
 * The port stayed, because for a while the answer still had to come from the
 * host — and it kept the provider name alive there instead, one repo further
 * out. It is now an override rather than the only door.
 *
 * NEVER for a stub connection: a stub token cannot mint a real key, and the
 * doomed outbound call would run (with retries) on every checkout load of every
 * stub-mode merchant.
 */
async function backfillKey(
  deps: CheckoutConfigDeps,
  merchant: MerchantRef,
  entry: ClientProviderConfig,
  isStub: boolean,
): Promise<string | null> {
  if (entry.tokenization !== 'PUBLIC_KEY' || isStub) return null;
  const credentials = await deps.credentials.getCredentials(merchant, entry.provider);
  if (!credentials) return null;
  if (deps.browserKey) return deps.browserKey(merchant, entry.provider, credentials);
  if (!deps.providers) return null;
  return mintBrowserKey(
    { providers: deps.providers, connections: deps.connections },
    merchant,
    entry.provider,
    credentials,
  );
}

/**
 * Whether this entry may declare Apple Pay (contract R5): a merchant identity
 * the port reports, or a STUB connection — the same short-circuit the
 * enrolment takes (`providers/pagbank-wallets.ts`), so an e2e run renders the
 * button without an Apple certificate. Stub is read off the RESOLVED
 * credentials, which re-decide it against the deployment's stub mode, never
 * off the stored column alone.
 *
 * Fails CLOSED: a port or credential read that throws declares nothing. A
 * missing button is recoverable; a button whose sheet cannot validate is not.
 */
async function applePayConfigured(
  deps: CheckoutConfigDeps,
  merchant: MerchantRef,
  entry: ClientProviderConfig,
  identity: () => Promise<boolean>,
): Promise<boolean> {
  if (!entry.wallets.includes('APPLE_PAY')) return false;
  if (await identity()) return true;
  const credentials = await deps.credentials.getCredentials(merchant, entry.provider).catch(() => null);
  return credentials?.stub === true;
}

/**
 * Whether the identity may open an Apple Pay session on the page's domain
 * (FUT-5370). Apple opens a session only for a domain registered on the
 * Merchant ID, so a button drawn on any other domain is one whose sheet fails
 * validation with `INVALID_DOMAIN`: a store's own custom domain, until it is
 * registered. No domain given, or an identity with no `domains` list: nothing
 * to check, the declaration stands, as the validation itself does.
 */
function servesDomain(identity: ApplePayMerchantIdentity | null, domain: string | undefined): boolean {
  if (!identity) return false;
  if (domain === undefined || !identity.domains) return true;
  const page = domain.toLowerCase();
  return identity.domains.some((entry) => entry.toLowerCase() === page);
}

/** Ask the identity port at most once per config read, however many entries declare Apple Pay. */
function identityOnce(deps: CheckoutConfigDeps, merchant: MerchantRef, domain: string | undefined): () => Promise<boolean> {
  let answer: Promise<boolean> | undefined;
  return () => {
    const port = deps.applePay;
    answer ??= port
      ? Promise.resolve()
          .then(() => port.merchantIdentity(merchant))
          .then((identity) => servesDomain(identity, domain), () => false)
      : Promise.resolve(false);
    return answer;
  };
}

/**
 * The wallets this read may offer, asking the approval port at most once per
 * wallet however many entries declare it. No port: every wallet; a port that
 * throws: not that one.
 */
function approvalOnce(deps: CheckoutConfigDeps): (wallet: WalletType) => Promise<boolean> {
  const answers = new Map<WalletType, Promise<boolean>>();
  return (wallet) => {
    const port = deps.walletApproval;
    if (!port) return Promise.resolve(true);
    let answer = answers.get(wallet);
    if (!answer) {
      answer = Promise.resolve()
        .then(() => port(wallet))
        .then((approved) => approved === true, () => false);
      answers.set(wallet, answer);
    }
    return answer;
  };
}

/** The entry with every wallet the platform may not offer yet taken out. */
async function withApprovedWallets(
  entry: ClientProviderConfig,
  approved: (wallet: WalletType) => Promise<boolean>,
): Promise<ClientProviderConfig> {
  const answers = await Promise.all(entry.wallets.map(approved));
  const wallets = entry.wallets.filter((_, index) => answers[index]);
  const googlePay = wallets.includes('GOOGLE_PAY') || !entry.wallets.includes('GOOGLE_PAY') ? entry.googlePay : null;
  return { ...entry, wallets, googlePay };
}

/** The entry's Google Pay parameters with the platform's merchant id, when both are there. */
function withMerchantInfo(
  googlePay: ClientProviderConfig['googlePay'],
  merchant: CheckoutConfigDeps['googlePayMerchant'],
): ClientProviderConfig['googlePay'] {
  if (!googlePay || !merchant?.merchantId) return googlePay;
  return { ...googlePay, merchantInfo: { ...merchant } };
}

/**
 * One chain entry's buyer-safe view: what the adapter declares, plus the two
 * facts only the stored row knows — whether this connection runs the stub, and
 * the lazily-backfilled key for a provider that can mint one on demand.
 */
async function toBuyerLink(
  deps: CheckoutConfigDeps,
  merchant: MerchantRef,
  declared: ClientProviderConfig,
  asked: { identity: () => Promise<boolean>; approved: (wallet: WalletType) => Promise<boolean> },
): Promise<BuyerProviderLink> {
  const { identity } = asked;
  const entry = await withApprovedWallets(declared, asked.approved);
  const stored = await deps.connections.get(merchant, entry.provider);
  const isStub = stored?.stub === true;
  // A raw-seeded row can carry `""` — normalize to null so a blank never
  // defeats the mock gate here or the client's availability check.
  const publicKey =
    (entry.publicKey || null) ?? (await backfillKey(deps, merchant, entry, isStub));
  return {
    provider: entry.provider,
    displayName: entry.displayName,
    tokenization: entry.tokenization,
    publicKey,
    mockTokenization: isStub && publicKey === null,
    methods: [...entry.methods],
    wallets: declaredWallets(entry.wallets, await applePayConfigured(deps, merchant, entry, identity)),
    googlePay: withMerchantInfo(entry.googlePay, deps.googlePayMerchant),
    debit: entry.debit,
    customerSchema: [...entry.customerSchema],
    checkoutScreen: entry.checkoutScreen,
    confirmation: entry.confirmation,
  };
}

export interface BuyerCheckoutConfigOptions {
  /**
   * Leave out the providers only a person can confirm (a lane nobody watches);
   * see `ChargeOptions.confirmation`.
   */
  confirmation?: 'AUTOMATIC';
  /**
   * The domain of the page the buyer is on (FUT-5370): the storefront's host,
   * lower-cased, no port. Given, `APPLE_PAY` is declared only when the merchant
   * identity is registered for it, so a store's custom domain that Apple does
   * not know draws no Apple Pay button (nor its QR path) whose sheet would
   * fail. Omitted, the declaration is what it was.
   */
  domain?: string;
}

/** Resolve the merchant's buyer-safe payment config. */
export async function buyerCheckoutConfig(
  deps: CheckoutConfigDeps,
  merchant: MerchantRef,
  options: BuyerCheckoutConfigOptions = {},
): Promise<BuyerCheckoutConfig> {
  const all = await deps.gateway.clientConfigChain(merchant);
  // `clientConfigChain` is already the plan-limited, priority-ordered list.
  // Nothing here sorts or reinterprets it: the order is the merchant's decision
  // and the storefront is a reader of it. The one filter is the caller's
  // (`ChargeOptions.confirmation`): a lane nobody watches leaves out the
  // providers only a person can confirm, exactly as its charge walk will.
  const entries = options.confirmation === 'AUTOMATIC' ? all.filter((entry) => entry.confirmation !== 'MANUAL') : all;
  const asked = { identity: identityOnce(deps, merchant, options.domain), approved: approvalOnce(deps) };
  const chain = await Promise.all(entries.map((entry) => toBuyerLink(deps, merchant, entry, asked)));
  const head = chain[0];
  if (!head) return NO_PROVIDER;
  return {
    provider: head.provider,
    tokenization: head.tokenization,
    publicKey: head.publicKey,
    mockTokenization: head.mockTokenization,
    methods: chainMethods(entries),
    chain,
  };
}

/** Tokenization schemes that give the BROWSER a card form of its own. */
const IN_BROWSER_TOKENIZATION: ReadonlySet<string> = new Set(['PUBLIC_KEY', 'SDK']);

/**
 * Whether THIS METHOD is handed to the provider's OWN page before any charge
 * exists (FUT-556 / FUT-563 / FUT-747).
 *
 * Asked of the adapters' declared `tokenization`, never of their names: a
 * REDIRECT provider hands back a `hostedCheckoutUrl` instead of a PIX payload or
 * a tokenizable card form, and the checkout has to know that BEFORE it decides
 * how to raise the charge.
 *
 * PER METHOD, and only CARD can be answered in advance at all. TOKENIZATION IS
 * A CARD FACT: it says how the browser turns a PAN into an instrument, and a PIX
 * charge has no instrument to mint — it is a QR the provider returns. Asked
 * globally over the chain, the question conflated "nobody can tokenize a card
 * here" with "this checkout is hosted", so the simplest store there is — one
 * PIX-only provider, honestly declaring `NONE` — was routed into hosted-CARD
 * handling and could take no PIX at all.
 *
 * Whether a PIX buyer ends up on a provider's page is therefore NOT a property
 * of the config: it is a property of the charge that the walk actually raised,
 * read off that snapshot's `hostedCheckoutUrl` (FUT-563). Answering it from the
 * chain up front is the same mistake in the other direction.
 *
 * Asked of the WHOLE CHAIN, not the head, and of the entries that can take a
 * CARD — the same subset the walk itself will attempt, since `resolveProvider`
 * skips a provider whose capabilities exclude the method. A merchant whose head
 * is a hosted page but whose next acquirer tokenizes in the browser must still
 * show the card form, or the buyer is handed over before the chain has been
 * walked and the failover the merchant configured can never happen.
 *
 * Answers false when no entry takes a card (an empty chain included): there is
 * no card path to choose a surface for, and a card charge raised there is
 * refused honestly by the exhausted walk rather than by a missing link.
 */
export function usesHostedCheckout(
  config: BuyerCheckoutConfig,
  method: PaymentMethodKind,
): boolean {
  if (method !== 'CARD') return false;
  const acquirers = config.chain.filter((entry) => entry.methods.includes('CARD'));
  if (acquirers.length === 0) return false;
  return !acquirers.some((entry) => IN_BROWSER_TOKENIZATION.has(entry.tokenization));
}
