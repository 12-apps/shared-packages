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
import { applePayDomain } from './validate';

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

/** Apple answered that the merchant holds none of these names: an unregistration has nothing left to do. */
function notRegistered(error: unknown): boolean {
  return error instanceof ApplePayRegistrationError && error.httpStatus === 417;
}

const NOT_A_DOMAIN: ApplePayDomainError = {
  code: 'INVALID_REQUEST',
  message: 'A domain is not a fully qualified domain name',
};

/**
 * Register the wanted names when any of them is not REGISTERED yet. A name
 * that is not a domain at all fails on its own, so it never blocks its
 * siblings; Apple's own answer still covers the whole list it was sent.
 * Store writes run outside the call's `catch`: a database failure propagates
 * instead of being recorded as Apple's.
 */
async function registerWanted(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
  rows: readonly ApplePayDomainRecord[],
  result: ApplePayDomainSyncResult,
): Promise<void> {
  const wantedRows = rows.filter((row) => row.wanted);
  const invalid = wantedRows.filter((row) => applePayDomain(row.hostname) === null && row.status !== 'FAILED');
  if (invalid.length > 0) {
    const names = invalid.map((row) => row.hostname);
    await deps.store.markFailed(input.tenantId, names, NOT_A_DOMAIN);
    result.failed.push(...names);
  }
  const valid = wantedRows.filter((row) => applePayDomain(row.hostname) !== null);
  const pending = valid.filter((row) => row.status !== 'REGISTERED').map((row) => row.hostname);
  if (pending.length === 0) return;
  let refusal: ReturnType<typeof errorOf> | null = null;
  try {
    await deps.client.registerMerchant({
      partnerInternalMerchantIdentifier: applePayPartnerMerchantId(input.tenantId),
      partnerMerchantName: input.merchantName,
      domainNames: valid.map((row) => row.hostname),
      merchantUrl: input.merchantUrl,
    });
  } catch (error) {
    refusal = errorOf(error);
  }
  if (refusal === null) {
    await deps.store.markRegistered(input.tenantId, pending);
    result.registered.push(...pending);
    return;
  }
  const { retryable, ...recorded } = refusal;
  await deps.store.markFailed(input.tenantId, pending, recorded);
  result.failed.push(...pending);
  result.retry ||= retryable;
}

/**
 * Unregister every name that left the wanted set and may be held by Apple:
 * REGISTERED, and FAILED too, since a registration that timed out may have
 * been applied. Only a name never sent (PENDING) is forgotten at once. Apple's
 * 417 ("not registered") means there is nothing to undo, so the name is
 * forgotten instead of retried forever.
 */
async function unregisterUnwanted(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
  rows: readonly ApplePayDomainRecord[],
  result: ApplePayDomainSyncResult,
): Promise<void> {
  const unwanted = rows.filter((row) => !row.wanted);
  const neverSent = unwanted.filter((row) => row.status === 'PENDING' || applePayDomain(row.hostname) === null);
  if (neverSent.length > 0) await deps.store.forget(input.tenantId, neverSent.map((row) => row.hostname));
  const sent = unwanted.filter((row) => !neverSent.includes(row));
  // Two calls, so a 417 a never-applied FAILED name provokes can never forget a REGISTERED sibling.
  for (const status of ['REGISTERED', 'FAILED'] as const) {
    const names = sent.filter((row) => row.status === status).map((row) => row.hostname);
    if (names.length > 0) await unregisterNames(input, deps, names, result);
  }
}

async function unregisterNames(
  input: ApplePayDomainSyncInput,
  deps: { store: ApplePayDomainStore; client: ApplePayRegistrationClient },
  leaving: string[],
  result: ApplePayDomainSyncResult,
): Promise<void> {
  let refusal: unknown = null;
  try {
    await deps.client.unregisterMerchant({
      partnerInternalMerchantIdentifier: applePayPartnerMerchantId(input.tenantId),
      domainNames: leaving,
      reason: input.removalReason ?? DEFAULT_REASON,
    });
  } catch (error) {
    refusal = error ?? new Error('unregisterMerchant failed');
  }
  if (refusal === null || notRegistered(refusal)) {
    await deps.store.forget(input.tenantId, leaving);
    result.unregistered.push(...leaving);
    return;
  }
  const { retryable, ...recorded } = errorOf(refusal);
  await deps.store.noteError(input.tenantId, leaving, recorded);
  result.failed.push(...leaving);
  result.retry ||= retryable;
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
