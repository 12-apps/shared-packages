/**
 * A recorder for the HTTP calls a provider adapter makes — the evidence half
 * of a homologação (FUT-3696).
 *
 * A reviewer asks for "the requests and responses your integration sends",
 * and the only honest answer is the calls the PRODUCTION code path made: a
 * generator that rebuilt payloads by hand would be evidence of the generator.
 * So the adapters' wire calls go through {@link recordedFetch}, which is plain
 * `fetch` unless the caller is inside a recording (`recordTraffic`) — then each call is
 * also written down, redacted AS it is recorded, so a secret is never held in
 * the log at all, not even briefly.
 *
 * The per-call context is an AsyncLocalStorage rather than a module-level
 * flag: two operators running at once, or a checkout charging while evidence
 * is recorded, must never see each other's calls. It is INSTALLED by the
 * server-only `./homologacao-evidence` subpath rather than imported here,
 * because this module sits under the root entry, which the frontend's stories
 * value-import and which may reach no Node builtin
 * (`scripts/root-entry-browser-safe-gate.mjs`). Until something installs it,
 * {@link recordedFetch} is exactly `fetch`.
 */

import { observedExchange } from './exchange-log';
import { throughProviderTransport, type ProviderWireInit } from './provider-transport';

/** One call as it went over the wire, with every secret already removed. */
export interface RecordedHttpCall {
  /** When the request left, ISO-8601 UTC. */
  at: string;
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody?: unknown;
  /** Absent when the request never got an answer (see `error`). */
  status?: number;
  statusText?: string;
  responseBody?: unknown;
  /** The network failure, when there was no response. */
  error?: string;
  /**
   * A short one-way fingerprint of the bearer token this call carried — never
   * the token. It is what lets the evidence PROVE which credential authenticated
   * an order (the seller's, not the platform's) without showing either.
   */
  bearerFingerprint?: string;
}

const REDACTED = '***REDACTED***';

/** The slice of AsyncLocalStorage the recorder needs — see the module doc. */
interface TrafficContext {
  getStore(): RecordedHttpCall[] | undefined;
  run<T>(store: RecordedHttpCall[], fn: () => T): T;
  /** A short one-way digest of a secret (the server half supplies SHA-256). */
  fingerprint(secret: string): string;
}

let context: TrafficContext | null = null;

/** Called once, by the server-only subpath that owns the AsyncLocalStorage. */
export function installTrafficContext(installed: TrafficContext): void {
  context = installed;
}

/** The installed context — null when no server-only code has loaded yet. */
export function trafficContext(): TrafficContext | null {
  return context;
}

/**
 * `fetch`, recorded when a recording is active, and in the host's integration
 * log when one is in context (`exchange-log.ts`). Same contract as `fetch`.
 * Through the host's installed transport when there is one
 * (`./provider-transport.ts`): each attempt it makes is recorded on its own.
 */
export function recordedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return throughProviderTransport(url, init as ProviderWireInit, (wireUrl, wireInit) =>
    observedExchange(wireUrl, wireInit, () => trafficRecordedFetch(wireUrl, wireInit)),
  );
}

async function trafficRecordedFetch(url: string, init: RequestInit): Promise<Response> {
  const log = context?.getStore();
  if (!log) return fetch(url, init);
  const entry = requestEntry(url, init, context?.fingerprint);
  try {
    const res = await fetch(url, init);
    const text = await res.clone().text().catch(() => '');
    entry.status = res.status;
    entry.statusText = res.statusText;
    if (text !== '') entry.responseBody = redactValue(parseBody(text));
    log.push(entry);
    return res;
  } catch (error) {
    entry.error = error instanceof Error ? error.message : String(error);
    log.push(entry);
    throw error;
  }
}

/** The request half of a recorded call — redacted before it is held. */
function requestEntry(url: string, init: RequestInit, fingerprint: Fingerprint): RecordedHttpCall {
  return {
    at: new Date().toISOString(),
    method: init.method ?? 'GET',
    url: redactUrl(url),
    requestHeaders: redactHeaders(init.headers, fingerprint),
    ...bearerOf(init.headers, fingerprint),
    ...(typeof init.body === 'string' ? { requestBody: redactValue(parseBody(init.body)) } : {}),
  };
}

/**
 * Headers whose VALUE is a credential. `X_CLIENT_ID` is not on the list: the
 * client id is the application's public name, and the reviewer needs it.
 */
const SECRET_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x_client_secret',
  'x-client-secret',
  'x-authenticity-token',
]);

/** Body keys whose value is a credential or the card itself, wherever they sit. */
const SECRET_KEYS = new Set([
  'access_token',
  'refresh_token',
  'client_secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'accounttoken',
  'webhooktoken',
  'clientsecret',
  'password',
  'cvv',
  'security_code',
  'securitycode',
  'encrypted',
  // A decrypted Apple Pay token (FUT-5370): the device card number and its
  // one-time cryptogram, sent to PagBank as a network-token charge.
  'network_token',
  'networktoken',
  'cryptogram',
  // The 3-D Secure session (FUT-3754): it authorizes an authentication against
  // the seller's account for 30 minutes, so the evidence file never carries it.
  'session',
]);

/** Inside a `card` object these identify the instrument: PAN and vault id. */
const CARD_KEYS = new Set(['number', 'id']);

/**
 * Inside a card's `wallet` (FUT-3755), `key` IS the instrument: Google Pay's
 * token or Apple Pay's `paymentData`, a one-time payment credential. Only
 * there — a `key` anywhere else (an idempotency key, a public key's name) is
 * not a secret, and hiding it would hide evidence.
 */
const WALLET_KEYS = new Set(['key']);

/**
 * Personal data a production order carries for the real cardholder
 * (FUT-4198): the CPF/CNPJ wherever it sits, and a phone's number. Not a
 * credential, so it is MASKED, not removed: the reviewer still sees that the
 * field was sent and its last digits, never the whole document or number.
 */
const PERSONAL_KEYS = new Set(['tax_id', 'taxid']);
const PHONE_KEYS = new Set(['number']);
const KEEP_LAST = { taxId: 2, phone: 4 } as const;

/** `12345678909` → `*********09`: the shape stays, the digits do not. */
export function maskDigits(value: unknown, keep: number): unknown {
  if (typeof value !== 'string' && typeof value !== 'number') return value;
  const text = String(value);
  return text.length <= keep ? '*'.repeat(text.length) : '*'.repeat(text.length - keep) + text.slice(-keep);
}

/** Where a value sits, as far as the redaction rules care: a card, a card's wallet, a phone, or elsewhere. */
type Within = 'NONE' | 'CARD' | 'CARD_WALLET' | 'PHONE';

function childWithin(within: Within, lower: string): Within {
  if (lower === 'card') return 'CARD';
  if (lower === 'phones' || lower === 'phone') return 'PHONE';
  return within === 'CARD' && lower === 'wallet' ? 'CARD_WALLET' : 'NONE';
}

/** URL query parameters that carry a credential or a one-time code. */
/**
 * `state` too: while a connect is open it is the one value that lets someone
 * else complete it (a login-CSRF on the callback), and the file is downloadable
 * by every operator who can read the platform's payments.
 */
const SECRET_PARAMS = ['code', 'state', 'access_token', 'refresh_token', 'token', 'client_secret'];

type Fingerprint = ((secret: string) => string) | undefined;

function bearerToken(headers: RequestInit['headers']): string | null {
  const match = /^bearer (.+)$/i.exec(new Headers(headers).get('authorization') ?? '');
  return match?.[1] ?? null;
}

function bearerOf(headers: RequestInit['headers'], fingerprint: Fingerprint): { bearerFingerprint?: string } {
  const token = bearerToken(headers);
  return token && fingerprint ? { bearerFingerprint: fingerprint(token) } : {};
}

function redactHeaders(headers: RequestInit['headers'], fingerprint: Fingerprint): Record<string, string> {
  const out: Record<string, string> = {};
  const token = bearerToken(headers);
  new Headers(headers).forEach((value, key) => {
    if (!SECRET_HEADERS.has(key)) {
      out[key] = value;
      return;
    }
    // Keep the scheme so the reader can see a bearer token WAS sent, and its
    // fingerprint so the reader can see WHICH one.
    const print = token && fingerprint ? ` (sha256:${fingerprint(token)})` : '';
    out[key] = key === 'authorization' && token ? `Bearer ${REDACTED}${print}` : REDACTED;
  });
  return out;
}

/** The URL with every credential-bearing query parameter replaced. */
export function redactUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  for (const param of SECRET_PARAMS) {
    if (parsed.searchParams.has(param)) parsed.searchParams.set(param, REDACTED);
  }
  return parsed.toString();
}

/**
 * A deep copy with every secret value replaced. An OAuth `code` is redacted
 * only where it IS the authorization code (beside a `grant_type`): PagBank's
 * `payment_response.code` is the decline code, and hiding it would hide the
 * one thing a declined-card evidence exists to show.
 */
export function redactValue(value: unknown, within: Within = 'NONE'): unknown {
  if (Array.isArray(value)) return value.map((item) => redactValue(item, within));
  if (value === null || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const oauthBody = 'grant_type' in record;
  return Object.fromEntries(
    Object.entries(record).map(([key, child]) => {
      const lower = key.toLowerCase();
      if (SECRET_KEYS.has(lower) || (oauthBody && lower === 'code') || instrumentKey(within, lower)) {
        return [key, REDACTED];
      }
      if (PERSONAL_KEYS.has(lower)) return [key, maskDigits(child, KEEP_LAST.taxId)];
      if (within === 'PHONE' && PHONE_KEYS.has(lower)) return [key, maskDigits(child, KEEP_LAST.phone)];
      // A phone sent as one string, not as `phones[]` objects, is masked the same way.
      if (lower === 'phone' && typeof child !== 'object') return [key, maskDigits(child, KEEP_LAST.phone)];
      return [key, redactValue(child, childWithin(within, lower))];
    }),
  );
}

/** A key that names the card itself where it sits: the PAN or vault id in a card, the token in its wallet. */
function instrumentKey(within: Within, lower: string): boolean {
  return (within === 'CARD' && CARD_KEYS.has(lower)) || (within === 'CARD_WALLET' && WALLET_KEYS.has(lower));
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
