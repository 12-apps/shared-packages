import { mayChargeCardOf } from './card-instrument';
import { allInCurrency, firstInCurrency } from './currency';
import { CredentialsError, UnsupportedOperationError } from './errors';
import type { PaymentsGateway } from './gateway';
import { isPermanentProviderRefusal } from './error-readers';
import type { PaymentProviderAdapter } from './provider';
import type { MerchantRef, ProviderName, ResolvedCredentials } from './types';

/**
 * The gateway's card-vaulting methods.
 *
 * Split out of `gateway.ts`, which had already factored this block into its own
 * function "to keep the gateway builder in budget" and has since reached the
 * same ceiling as a FILE. Nothing changed in the move; since then `activeVault`
 * also takes a NAMED provider (FUT-3138).
 */

/** The slice of the gateway config this module needs. */
interface VaultConfig {
  providers: {
    has(name: string): boolean;
    get(name: string): PaymentProviderAdapter;
  };
  credentials: {
    providerChain(merchant: MerchantRef): Promise<ProviderName[]>;
    defaultProvider(merchant: MerchantRef): Promise<string | null>;
    getCredentials(merchant: MerchantRef, provider: string): Promise<ResolvedCredentials | null>;
  };
}

type VaultingAdapter = PaymentProviderAdapter & {
  vault: NonNullable<PaymentProviderAdapter['vault']>;
};

/**
 * Resolve the provider to vault at and prove it can vault: the one the caller
 * NAMED, or else the merchant's ACTIVE provider, the chain head.
 *
 * Pinned to ONE provider with no failover, and the reason is the same one
 * `core/card-instrument.ts` documents: an instrument minted at provider #2 is
 * garbage input to the provider we actually collect through. Vaulting
 * "wherever works" would succeed on the screen and fail months later on a
 * timer, with the tenant long gone.
 *
 * Who names one: the buyer checkout, with the chain's CARD provider (FUT-3138)
 * — a head that takes no card (a PIX-only acquirer, the store's own Pix key)
 * never charges one. The head stays the default because the head is what
 * every other vault caller pairs it with: subscription billing loads the
 * head's customer and collects at the head, so vaulting elsewhere would leave
 * a card no cycle can charge.
 */
async function activeVault(
  config: VaultConfig,
  merchant: MerchantRef,
  provider?: ProviderName,
): Promise<{ adapter: VaultingAdapter; creds: ResolvedCredentials }> {
  const name = provider ?? (await config.credentials.defaultProvider(merchant));
  if (!name || !config.providers.has(name)) {
    throw new CredentialsError(
      name ?? 'none',
      `No payment provider configured for ${merchant.kind}:${merchant.id}`,
    );
  }
  const adapter = config.providers.get(name);
  if (!adapter.vault) throw new UnsupportedOperationError(adapter.name, 'card vaulting');
  const creds = await config.credentials.getCredentials(merchant, name);
  if (!creds) {
    throw new CredentialsError(
      name,
      `Provider ${name} is not connected for ${merchant.kind}:${merchant.id}`,
    );
  }
  return { adapter: adapter as VaultingAdapter, creds };
}

/**
 * The connection's credentials with its browser key filled in (FUT-5999).
 *
 * The same key the checkout backfills: an adapter declaring `browserKey`
 * (PagBank's card public key) may store none — a connection seeded with only a
 * token, an OAuth store that never pasted one — and minting it with the
 * connection's OWN credentials is what the checkout already does. Without this
 * the vault's `begin` refused a connection every checkout could use. Best
 * effort, like the mint: no key minted leaves the credentials as they were,
 * and the adapter's own refusal stands. A stub connection mints nothing.
 */
async function withBrowserKey(adapter: PaymentProviderAdapter, creds: ResolvedCredentials): Promise<ResolvedCredentials> {
  const capability = adapter.browserKey;
  if (!capability || creds.stub || creds.fields[capability.field]) return creds;
  const minted = await capability.mint(creds).catch(() => null);
  return minted ? { ...creds, fields: { ...creds.fields, [capability.field]: minted } } : creds;
}

/** Detach a saved instrument at a NAMED provider. */
async function forgetVaultAt(
  config: VaultConfig,
  merchant: MerchantRef,
  provider: string,
  input: Parameters<NonNullable<NonNullable<PaymentProviderAdapter['vault']>['forget']>>[0],
): Promise<void> {
  // NAMED provider, not the chain head — the one asymmetry between saving a
  // card and un-saving one. A vault id belongs to the provider that minted it,
  // so after an acquirer switch the card to detach lives at yesterday's
  // provider while `beginVault` correctly pins to today's. Resolving the active
  // one here would send a `pm_` to an acquirer that has never heard of it and
  // call the resulting 404 a removal.
  const adapter = config.providers.get(provider);
  const forget = adapter.vault?.forget;
  if (!forget) throw new UnsupportedOperationError(adapter.name, 'forgetting a saved card');
  const creds = await config.credentials.getCredentials(merchant, provider);
  if (!creds) {
    throw new CredentialsError(
      provider,
      `Provider ${provider} is not connected for ${merchant.kind}:${merchant.id}`,
    );
  }
  await forget(input, creds);
}

/** One saved-card pointer a host holds — the handle on a provider-side vault entry. */
export interface VaultPointerRef {
  provider: string;
  instrumentId: string;
  customerRef?: string | null;
}

/**
 * Detach EVERY pointer a merchant holds, not the one on a screen — a card can
 * live at yesterday's acquirer as well as today's, and removing only the
 * visible one leaves a card on file the owner believes is gone, chargeable
 * again the day someone switches acquirer back (ported from the first
 * adopting host, FUT-760).
 *
 * Provider first, pointer second: the host's row holds the ONLY handle on the
 * vault entry, so `dropPointer` runs after the detach — a failed detach with
 * the row already gone would strand a stored card nothing can ever reach.
 *
 * When the provider will not co-operate, the pointer is dropped anyway UNLESS
 * a retry could plausibly fix it by itself. A permanent refusal — no detach
 * support, a disconnected acquirer, a rejected id — drops the pointer and
 * accepts residue at the provider's end, because it is the pointer that makes
 * a charge possible and the owner asked to stop being charged. A RETRIABLE
 * failure answers `{ ok: false }` instead: clicking again in ten seconds
 * genuinely works, and losing the handle costs more than a second click.
 * Anything that is not the provider's own verdict also stops the loop — a
 * bug on this side of the seam is never permission to delete a payment
 * record.
 */
export async function forgetVaultPointers(
  gateway: {
    forgetVault: (
      merchant: MerchantRef,
      provider: string,
      input: { instrumentId: string; customerRef?: string },
    ) => Promise<void>;
  },
  merchant: MerchantRef,
  pointers: readonly VaultPointerRef[],
  dropPointer: (pointer: VaultPointerRef) => Promise<void>,
): Promise<{ ok: boolean }> {
  for (const pointer of pointers) {
    try {
      await gateway.forgetVault(merchant, pointer.provider, {
        instrumentId: pointer.instrumentId,
        customerRef: pointer.customerRef ?? undefined,
      });
    } catch (error) {
      if (!isPermanentProviderRefusal(error)) return { ok: false };
    }
    // Reached on a clean detach and on a refusal judged permanent — in both
    // cases the provider is not going to hold this card for us.
    await dropPointer(pointer);
  }
  return { ok: true };
}

/**
 * The vault methods, factored out to keep the gateway builder in budget — with
 * `providerFor`, which a vault caller asks first: a card is saved where its
 * cycles will be charged, and a dollar subscription is charged at the first
 * provider of the chain that takes dollars (FUT-5898).
 */
export function vaultMethods(
  config: VaultConfig,
): Pick<PaymentsGateway, 'beginVault' | 'completeVault' | 'forgetVault' | 'providerFor' | 'providersFor'> {
  return {
    async beginVault(merchant, input, provider) {
      const { adapter, creds } = await activeVault(config, merchant, provider);
      return adapter.vault.begin(input, await withBrowserKey(adapter, creds));
    },
    async completeVault(merchant, input, provider) {
      const { adapter, creds } = await activeVault(config, merchant, provider);
      return adapter.vault.complete(input, creds);
    },
    async forgetVault(merchant, provider, input) {
      await forgetVaultAt(config, merchant, provider, input);
    },
    providerFor: async (merchant, currency, method) =>
      firstInCurrency(config.providers, await config.credentials.providerChain(merchant), method, currency),
    async providersFor(merchant, { method, currency, cardOwner, chain }) {
      const able = allInCurrency(config.providers, chain ?? (await config.credentials.providerChain(merchant)), method, currency);
      if (method !== 'CARD' || !cardOwner) return able;
      return able.filter((name) => mayChargeCardOf(cardOwner, name, config.providers.get(name).capabilities));
    },
  };
}
