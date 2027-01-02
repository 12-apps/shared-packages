import { attemptFlights } from './attempt-flights';
import { resolveAttemptAt, type AttemptResolveMethods } from './attempt-resolve';
import { cancelChargeAt } from './charge-cancel';
import { captureChargeAt, type CaptureChargeMethods } from './charge-capture';
import { manualChargeMethods, type ManualChargeMethods } from './manual-charge';
import { refreshOneCharge } from './charge-refresh';
import { withProviderFailureReports } from './gateway-reporting';
import type { ProviderFailureReporter } from './provider-failure';
import type { RefreshOptions } from './refresh-options';
import { type ChargeWalkDeps, type FailoverPolicy, walkChargeChain } from './charge-walk';
import { type ClientProviderConfig, toClientProviderConfig } from './client-view';
import { CredentialsError, UnsupportedOperationError } from './errors';
import { assertPartialRefundAllowed } from './partial-refund';
import type {
  AttemptLedger,
  ChargeStore,
  CredentialStore,
  StoredCharge,
  WebhookEventHandler,
  WebhookInbox,
} from './ports';
import { vaultMethods } from './gateway-vault';
import type { PaymentProviderAdapter } from './provider';
import type { ProviderHealth } from './provider-health';
import type { SettlementHints } from './settlement-hints';
import { recordOwnRefund } from './refund-parts';
import type { ProviderRegistry } from './registry';
import { providersStillWalkedPast } from './walk-history';
import { runWebhookPipeline, type WebhookPipelineObserver } from './webhook-pipeline';
import { withIntegrationLog, withMerchantExchanges } from './exchange-adapters';
import type { PaymentsIntegrationLogSource } from './exchange-log';
import { recordWebhookDelivery } from './exchange-webhook';
import { withDeliveryHandler, type WebhookDeliveryOptions } from './webhook-delivery';
import {
  replayRetryableWebhooks,
  type WebhookReplayOptions,
  type WebhookReplayReport,
} from './webhook-replay';
import type {
  ChargeInput,
  ChargeSnapshot,
  MerchantRef,
  NormalizedWebhookEvent,
  ProviderName,
  RefundSnapshot,
  RefundInput,
  ResolvedCredentials,
  WebhookDelivery,
} from './types';
import type { VaultBeginInput, VaultCompleteInput, VaultedInstrument, VaultForgetInput, VaultSession } from './vault-types';
import { quoteInstallmentsAt, type InstallmentQuoteMethods } from './installments';

/**
 * The gateway — the one object hosts talk to. It owns the cross-provider
 * invariants so no adapter and no host has to re-implement them:
 *
 *   - provider selection: charges walk the merchant's ORDERED chain and fail
 *     over, but only past a provider whose failure is proven to have created
 *     nothing (see `charge-walk.ts`); an explicit `options.provider` pins one
 *     provider and disables failover
 *   - capability gating (uniform `UnsupportedOperationError`s for single-
 *     provider operations; for charges it demotes to "try the next provider",
 *     since a chain member that cannot do boleto should not fail the charge)
 *   - credential resolution per (merchant, provider) via the host's port
 *   - charge idempotency: a retried `charge()` with the same
 *     `input.idempotencyKey` returns the existing charge. Three layers close
 *     the concurrent-retry window: (a) SAME-PROCESS concurrent calls with
 *     one key coalesce onto a single in-flight promise, so the adapter is
 *     called once; (b) the store's `(merchant, idempotencyKey)` uniqueness
 *     is atomic on insert, collapsing cross-process races to one row; and
 *     (c) the key is forwarded to providers with native idempotency, so a
 *     cross-process race that reaches the provider twice still cannot
 *     double-charge the buyer.
 *   - the webhook pipeline: verify → inbox dedup → parse → persist → notify
 *
 * It is deliberately thin over the ports: all durability lives in the host's
 * storage, all provider knowledge in the adapters.
 */
export interface PaymentsGatewayConfig<P extends string = string> {
  providers: ProviderRegistry<P>;
  credentials: CredentialStore;
  charges: ChargeStore;
  webhooks: WebhookInbox;
  /**
   * Failover audit trail. REQUIRED: it is what lets a retried charge resume a
   * walk instead of restarting it, which after an ambiguous failure is the
   * difference between reconciling one charge and creating a second.
   */
  attempts: AttemptLedger;
  /**
   * Whether a DECLINE advances the chain. Defaults to `TECHNICAL` — technical
   * failures fail over, declines do not. Cascading a declined card onto a
   * second acquirer is a legitimate practice but carries fraud and
   * interchange-fee consequences, so it is never the silent default.
   */
  failoverPolicy?: FailoverPolicy;
  /**
   * Per-merchant policy lookup. Without it every merchant shares the
   * construction-time default above, which makes the setting unreachable to
   * the people it is actually for. Hosts wire this to the settings store.
   */
  failoverPolicyFor?: (merchant: MerchantRef) => Promise<FailoverPolicy>;
  /**
   * Outage breaker: stop sending NEW charges to a provider that has proven
   * itself down. Optional — omitted, every provider is always attempted, which
   * is the behaviour before this existed. See `core/provider-health.ts`.
   */
  health?: ProviderHealth;
  /** Domain reaction to webhook-driven state changes (mark order paid, ...). */
  onWebhookEvent?: WebhookEventHandler;
  /**
   * Observability for inbound deliveries refused BEFORE the durable inbox
   * (credential lookup, signature verification) — otherwise traceless; see
   * `WebhookPipelineObserver`. Optional, observational only.
   */
  webhookObserver?: WebhookPipelineObserver;
  /**
   * Told of EVERY provider failure the gateway meets (FUT-4074): each charge
   * attempt that did not succeed, and each failed follow-up call. Optional for
   * compatibility, but a host that omits it is choosing to hear nothing when a
   * provider refuses and the walk quietly charges the next one. Never awaited;
   * a throw is contained. See `core/provider-failure.ts`.
   */
  onProviderFailure?: ProviderFailureReporter;
  /**
   * The host's integration-log recorder (FUT-572): every provider exchange and
   * inbound delivery, redacted and correlated (`core/exchange-log.ts`).
   * Best-effort; omitted, nothing is recorded and nothing else changes.
   */
  integrationLog?: PaymentsIntegrationLogSource;
}

export interface ChargeOptions<P extends string = string> {
  /**
   * Pin one provider. Failover is disabled entirely for the call: a caller
   * that named a provider gets that provider or an error, never a silent
   * substitution onto someone else's account.
   */
  provider?: P;
  /** Override the gateway-wide decline-cascading policy for one charge. */
  failoverPolicy?: FailoverPolicy;
  /**
   * `AUTOMATIC` leaves out every provider whose charges only the store can
   * confirm (`ProviderCapabilities.confirmation: 'MANUAL'`) — for a lane where
   * nobody is there to press "Confirmar". Absent: the whole chain.
   */
  confirmation?: 'AUTOMATIC';
  /** Walk THIS chain, read a moment ago, instead of reading the merchant's again. One switched off since is still refused. */
  chain?: readonly ProviderName[];
  /**
   * Send a NEW charge to these providers only, whatever the chain or `provider`
   * says: any other is skipped and reported, and none left is
   * `NoProviderSucceededError`. A charge an earlier attempt made is still read back.
   */
  only?: readonly ProviderName[];
}

export interface PaymentsGateway<P extends string = string>
  extends ManualChargeMethods<P>, CaptureChargeMethods<P>, InstallmentQuoteMethods<P>, AttemptResolveMethods {
  /**
   * Create a charge, walking the merchant's provider chain until one
   * succeeds. Throws `AmbiguousChargeError` when a provider's outcome cannot
   * be determined — that is NOT a retryable failure, it is a charge that
   * needs reconciling — and `NoProviderSucceededError` when the chain is
   * exhausted. A decline is returned as a stored charge, not thrown.
   */
  charge(merchant: MerchantRef, input: ChargeInput, options?: ChargeOptions<P>): Promise<StoredCharge>;
  /** Poll the provider and persist the fresh snapshot (webhook fallback). */
  refreshCharge(
    merchant: MerchantRef,
    provider: P,
    providerChargeId: string,
    hints?: SettlementHints,
    options?: RefreshOptions,
  ): Promise<ChargeSnapshot>;
  cancelCharge(merchant: MerchantRef, provider: P, providerChargeId: string): Promise<ChargeSnapshot>;
  refund(merchant: MerchantRef, provider: P, input: RefundInput): Promise<RefundSnapshot>;
  verifyCredentials(merchant: MerchantRef, provider: P): Promise<{ ok: boolean; message?: string }>;
  /**
   * VAULT a card for later off-session use, on the merchant's ACTIVE provider
   * (FUT-340). Two steps, because the middle one happens in the browser.
   *
   * Pinned to ONE provider on purpose, with no failover: the chain HEAD (what
   * billing collects at), or the `provider` a caller NAMES — the buyer checkout
   * names its card provider (FUT-3138). An instrument is
   * bound to the provider that minted it, so "vault it wherever works" would
   * produce a card the acquirer we actually collect through cannot read —
   * failing later, on a timer, with the tenant long gone from the screen.
   *
   * Throws `UnsupportedOperationError` for a provider with no vault, which is
   * the honest answer: some cannot save a card without taking money, and
   * charging somebody to store their card is not a substitution to make
   * silently.
   */
  beginVault(merchant: MerchantRef, input: VaultBeginInput, provider?: ProviderName): Promise<VaultSession>;
  completeVault(merchant: MerchantRef, input: VaultCompleteInput, provider?: ProviderName): Promise<VaultedInstrument>;
  /**
   * Take a vaulted card back off file at the provider that holds it.
   *
   * The provider is NAMED rather than resolved, and that is the one place
   * removal and saving disagree: an instrument is bound to its minter, so the
   * card a tenant wants gone may sit at an acquirer the platform stopped
   * collecting through months ago.
   *
   * Throws `UnsupportedOperationError` when that provider cannot detach and
   * `CredentialsError` when it is no longer connected. Both are real states —
   * the host decides whether to drop its own pointer anyway, because only the
   * host knows whether an undetachable vault entry is worse than a pointer it
   * can no longer honour.
   */
  forgetVault(merchant: MerchantRef, provider: P, input: VaultForgetInput): Promise<void>;
  /**
   * Client-safe config for the merchant's active provider: tokenization plus
   * the adapter's declared buyer requirements (`customerSchema`, FUT-595) —
   * what the checkout renders the buyer form from.
   */
  clientConfig(merchant: MerchantRef): Promise<ClientProviderConfig | null>;
  /**
   * Client config for EVERY provider in the chain, in failover order.
   *
   * This is what makes card failover possible. A card instrument is bound to
   * the provider that minted it, so a checkout that only tokenizes for the
   * head of the chain has produced something the remaining providers cannot
   * read — and the gateway will skip them rather than send it. A checkout
   * that wants a card charge to survive its first provider failing mints one
   * instrument per entry here and submits them as `card.tokensByProvider`.
   *
   * It also carries each member's `customerSchema`, so a checkout can collect
   * the UNION of the chain's buyer requirements up front (`unionCustomerFields`)
   * — the documented answer to "failover must not strand a charge for want of
   * a field nobody collected".
   */
  clientConfigChain(merchant: MerchantRef): Promise<ClientProviderConfig[]>;
  /**
   * The providers the walk under `idempotencyKey` FAILED OVER from and whose
   * outage breaker is STILL open (FUT-4072, `walk-history.ts`) — what tells a
   * link minted during a head outage that is still going on from one the
   * chain has since been reordered (or the head recovered) away from.
   */
  stillWalkedPast?(merchant: MerchantRef, idempotencyKey: string): Promise<ProviderName[]>;
  /** The first provider of the chain charging `currency` by `method`, or null (`core/currency.ts`). */
  providerFor?(merchant: MerchantRef, currency: string, method: ChargeInput['method']): Promise<ProviderName | null>;
  /**
   * EVERY provider a `charge` like this may reach, in order; `cardOwner` holds
   * the saved card it uses, `chain` is the merchant's when already read. Calls nobody.
   */
  providersFor?(
    merchant: MerchantRef,
    charge: { method: ChargeInput['method']; currency: string; cardOwner?: ProviderName; chain?: readonly ProviderName[] },
  ): Promise<ProviderName[]>;
  /**
   * Full inbound-webhook pipeline for a delivery already attributed to a
   * merchant (hosts attribute via the webhook URL, e.g. a per-merchant
   * connect key in the path). Returns the normalized events that were newly
   * processed ([] for duplicates). `options` adds one delivery's own reaction
   * (`./webhook-delivery.ts`).
   */
  handleWebhook(merchant: MerchantRef, delivery: WebhookDelivery, options?: WebhookDeliveryOptions): Promise<NormalizedWebhookEvent[]>;
  /**
   * Re-run the pipeline over inbox rows that are still owed work: handlers that
   * threw (FAILED) and deliveries whose process died before settling them
   * (PENDING — the provider already got its 2xx and will never redeliver).
   * Hosts schedule this as a single-flight sweep.
   *
   * It takes NO delivery — the rows come from the inbox — but it does re-run
   * `webhook.verify` over each one, exactly as `handleWebhook` does. For an
   * unsigned provider that check IS the payment confirmation, so a replay that
   * skipped it would assert PAID on a payment nobody re-confirmed;
   * `webhook-replay.ts` carries the full reasoning.
   */
  replayWebhooks(options?: WebhookReplayOptions): Promise<WebhookReplayReport>;
}

interface Resolved {
  adapter: PaymentProviderAdapter;
  creds: ResolvedCredentials;
}

type Resolver = (merchant: MerchantRef, provider?: string) => Promise<Resolved>;

function makeResolver<P extends string>(config: PaymentsGatewayConfig<P>): Resolver {
  return async (merchant, provider) => {
    const name: ProviderName | null =
      provider ?? (await config.credentials.defaultProvider(merchant));
    if (!name) {
      throw new CredentialsError('none', `No payment provider configured for ${merchant.kind}:${merchant.id}`);
    }
    const adapter = config.providers.get(name);
    const creds = await config.credentials.getCredentials(merchant, name);
    if (!creds) {
      throw new CredentialsError(name, `Provider ${name} is not connected for ${merchant.kind}:${merchant.id}`);
    }
    return { adapter, creds };
  };
}

/**
 * A chain member's credentials, or null when it is not chargeable. A refusal
 * (a disabled member) is absence, as in the walk; anything else — the store
 * itself failing — is not, and propagates (FUT-4072).
 */
async function chainCredentials(credentials: CredentialStore, merchant: MerchantRef, name: ProviderName) {
  try {
    return await credentials.getCredentials(merchant, name);
  } catch (error) {
    if (error instanceof CredentialsError) return null;
    throw error;
  }
}

function walkDepsOf<P extends string>(config: PaymentsGatewayConfig<P>): ChargeWalkDeps {
  return {
    providers: config.providers,
    credentials: config.credentials,
    charges: config.charges,
    attempts: config.attempts,
    failoverPolicy: config.failoverPolicy ?? 'TECHNICAL',
    failoverPolicyFor: config.failoverPolicyFor,
    health: config.health,
    onProviderFailure: config.onProviderFailure,
  };
}

/** What the store-confirmed charge decisions need from the gateway's config. */
function manualDepsOf<P extends string>(config: PaymentsGatewayConfig<P>) {
  return {
    charges: config.charges,
    onWebhookEvent: config.onWebhookEvent,
    adapterOf: (name: string) => config.providers.get(name),
  };
}

export function createPaymentsGateway<P extends string>(
  given: PaymentsGatewayConfig<P>,
): PaymentsGateway<P> & Required<InstallmentQuoteMethods<P> & AttemptResolveMethods> {
  const config = { ...given, providers: withIntegrationLog(given.providers, given.integrationLog) };
  const resolve = makeResolver(config);
  const walkDeps = walkDepsOf(config);
  const flights = attemptFlights();

  // Spread over, not wrapped: a quote and an ask are reads the walk's reporter never sees.
  const gateway = { quoteInstallments: quoteInstallmentsAt(resolve), resolveAttempt: resolveAttemptAt(walkDeps, flights), ...withProviderFailureReports(config.onProviderFailure, {
    async charge(merchant, input, options = {}) {
      if (!input.idempotencyKey) return walkChargeChain(walkDeps, merchant, input, options);
      return flights.charge(merchant, input.idempotencyKey, () => walkChargeChain(walkDeps, merchant, input, options));
    },

    refreshCharge: (merchant, provider, chargeId, hints, options) =>
      refreshOneCharge(config, resolve, merchant, provider, chargeId, hints, options?.signal),

    cancelCharge: cancelChargeAt(config.charges, resolve),
    captureCharge: captureChargeAt(config.charges, resolve),
    ...manualChargeMethods<P>(manualDepsOf(config)),
    async refund(merchant, provider, input) {
      const { adapter, creds } = await resolve(merchant, provider);
      if (!adapter.capabilities.refunds || !adapter.refund) {
        throw new UnsupportedOperationError(adapter.name, 'refunds');
      }
      const stored = await config.charges.findByProviderChargeId(provider, input.providerChargeId);
      if (input.amount) assertPartialRefundAllowed(adapter.name, adapter.capabilities);
      return recordOwnRefund(config, merchant, input, await adapter.refund(input, creds, stored?.snapshot.settlementHints));
    },

    async verifyCredentials(merchant, provider) {
      const { adapter, creds } = await resolve(merchant, provider);
      return adapter.verifyCredentials(creds);
    },

    ...vaultMethods(config),

    async clientConfig(merchant) {
      const name = await config.credentials.defaultProvider(merchant);
      if (!name) return null;
      const creds = await config.credentials.getCredentials(merchant, name);
      if (!creds) return null;
      return toClientProviderConfig(config.providers.get(name), creds);
    },

    async clientConfigChain(merchant) {
      const chain = await config.credentials.providerChain(merchant);
      const configs: ClientProviderConfig[] = [];
      for (const name of chain) {
        if (!config.providers.has(name)) continue;
        // A provider whose credentials cannot be resolved is simply absent
        // from the list rather than failing the whole call: the checkout can
        // still tokenize for the ones that ARE reachable.
        const creds = await chainCredentials(config.credentials, merchant, name);
        if (!creds) continue;
        configs.push(toClientProviderConfig(config.providers.get(name), creds));
      }
      return configs;
    },

    stillWalkedPast: (merchant, key) => providersStillWalkedPast(config.attempts, config.health, merchant, key),
    handleWebhook: (m, d, options) => recordWebhookDelivery(config, m, d, (webhookObserver) =>
      runWebhookPipeline(withDeliveryHandler({ ...config, webhookObserver }, options), (p) => resolve(m, p), m, d)),
    replayWebhooks: (options) => replayRetryableWebhooks(config, options),
  }) };
  return config.integrationLog ? withMerchantExchanges(gateway) : gateway;
}
