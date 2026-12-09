/**
 * Keeping a store's domains registered with Apple (FUT-5370): one idempotent
 * reconciliation between the domains the store SHOULD have registered (the
 * host's live, served names of a store that is not blocked) and the record the
 * host keeps of what Apple holds.
 *
 * - a wanted name not REGISTERED is registered (Apple receives the store's
 *   whole wanted list, so a repeat is harmless);
 * - a REGISTERED name no longer wanted is unregistered, then forgotten;
 * - a name never registered and no longer wanted is forgotten.
 *
 * A refusal is recorded on the names it concerns with Apple's own answer. The
 * result says whether a retry can help (a timeout, the network, a 5xx); the
 * host's job throws on it so its queue retries with backoff. Payment logic
 * stays here; the host only binds the store and the client.
 */
import { ApplePayRegistrationError, type ApplePayRegistrationClient } from './registration';
import { applePayPartnerMerchantId } from './platform-identity';

export type ApplePayDomainStatus = 'PENDING' | 'REGISTERED' | 'FAILED';

export interface ApplePayDomainRecord {
  hostname: string;
  status: ApplePayDomainStatus;
  /** False once the name left the store's wanted set: it is on its way out. */
  wanted: boolean;
}

/** What the sync records against a name: Apple's code, message and answer. */
export interface ApplePayDomainError {
  code: string;
  message: string;
  detail?: string;
}

/** The host's record of a store's domains with Apple. Every method is scoped to one store. */
export interface ApplePayDomainStore {
  /** Make `hostnames` exactly the wanted set: new names arrive PENDING, the others are marked unwanted. */
  want(tenantId: string, hostnames: readonly string[]): Promise<void>;
  rows(tenantId: string): Promise<readonly ApplePayDomainRecord[]>;
  markRegistered(tenantId: string, hostnames: readonly string[]): Promise<void>;
  /** A registration refused: the names become FAILED with the error. */
  markFailed(tenantId: string, hostnames: readonly string[], error: ApplePayDomainError): Promise<void>;
  /** An unregistration refused: the names keep their status, with the error, and are tried again. */
  noteError(tenantId: string, hostnames: readonly string[], error: ApplePayDomainError): Promise<void>;
  forget(tenantId: string, hostnames: readonly string[]): Promise<void>;
}

export interface ApplePayDomainSyncInput {
  tenantId: string;
  /** The store's name, as Apple shows it to its own reviewers. */
  merchantName: string;
  /** The names that should be registered now: live, served and the store not blocked. Empty unregisters everything. */
  desired: readonly string[];
  merchantUrl?: string;
  /** Why names leave, for Apple's `reason`. */
  removalReason?: string;
}

export interface ApplePayDomainSyncResult {
  registered: string[];
  unregistered: string[];
  failed: string[];
  /** A refusal a later attempt can overcome: the job should throw and be retried. */
  retry: boolean;
}

const DEFAULT_REASON = 'Domain removed from the store';

function errorOf(error: unknown): ApplePayDomainError & { retryable: boolean } {
  if (error instanceof ApplePayRegistrationError) {
    return { code: error.code, message: error.message, detail: error.detail, retryable: error.retryable };
  }
  return { code: 'UNREACHABLE', message: error instanceof Error ? error.message : String(error), retryable: true };
}

function normalize(names: readonly string[]): string[] {
  return [...new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))].sort();
}

async function registerWanted(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
  rows: readonly ApplePayDomainRecord[],
  result: ApplePayDomainSyncResult,
): Promise<void> {
  const wanted = rows.filter((row) => row.wanted).map((row) => row.hostname);
  const pending = rows.filter((row) => row.wanted && row.status !== 'REGISTERED').map((row) => row.hostname);
  if (pending.length === 0) return;
  try {
    await deps.client.registerMerchant({
      partnerInternalMerchantIdentifier: applePayPartnerMerchantId(input.tenantId),
      partnerMerchantName: input.merchantName,
      domainNames: wanted,
      merchantUrl: input.merchantUrl,
    });
    await deps.store.markRegistered(input.tenantId, pending);
    result.registered.push(...pending);
  } catch (error) {
    const { retryable, ...recorded } = errorOf(error);
    await deps.store.markFailed(input.tenantId, pending, recorded);
    result.failed.push(...pending);
    result.retry ||= retryable;
  }
}

async function unregisterUnwanted(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
  rows: readonly ApplePayDomainRecord[],
  result: ApplePayDomainSyncResult,
): Promise<void> {
  const leaving = rows.filter((row) => !row.wanted && row.status === 'REGISTERED').map((row) => row.hostname);
  const neverHeld = rows.filter((row) => !row.wanted && row.status !== 'REGISTERED').map((row) => row.hostname);
  if (neverHeld.length > 0) await deps.store.forget(input.tenantId, neverHeld);
  if (leaving.length === 0) return;
  try {
    await deps.client.unregisterMerchant({
      partnerInternalMerchantIdentifier: applePayPartnerMerchantId(input.tenantId),
      domainNames: leaving,
      reason: input.removalReason ?? DEFAULT_REASON,
    });
    await deps.store.forget(input.tenantId, leaving);
    result.unregistered.push(...leaving);
  } catch (error) {
    const { retryable, ...recorded } = errorOf(error);
    await deps.store.noteError(input.tenantId, leaving, recorded);
    result.failed.push(...leaving);
    result.retry ||= retryable;
  }
}

/** Reconcile one store. Never throws for Apple's answers; the store's own failures propagate. */
export async function syncApplePayDomains(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
): Promise<ApplePayDomainSyncResult> {
  const result: ApplePayDomainSyncResult = { registered: [], unregistered: [], failed: [], retry: false };
  await deps.store.want(input.tenantId, normalize(input.desired));
  const rows = await deps.store.rows(input.tenantId);
  await unregisterUnwanted(input, deps, rows, result);
  await registerWanted(input, deps, rows, result);
  return result;
}
