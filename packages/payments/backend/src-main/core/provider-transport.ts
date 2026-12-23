/**
 * The host's seam onto the wire (FUT-6126): every outbound provider request
 * the package makes can be handed to a transport the HOST installs, so the
 * host can put its own retry, timeout and attempt numbering around it (its
 * integration client) without the package knowing what that is.
 *
 * Installed once, process-wide, as {@link installTrafficContext} is. Until
 * something installs one, every site calls its own wire exactly as before:
 * global `fetch` (or the client-certificate transport) and the package's own
 * pre-send retry. Nothing changes for a host that never calls it.
 *
 * The installed transport WRAPS the package's wire rather than replacing it:
 * it is handed, per request, the function that puts that one request on the
 * wire — already recorded in the integration log and the homologação traffic
 * recorder, and presenting the merchant's client certificate where the
 * provider asks for one. So each call the transport makes to `wire` is one
 * attempt and one logged exchange, a retry included, and an mTLS provider
 * keeps its certificate.
 *
 * One request bypasses it: Apple Pay merchant validation given a host
 * `deps.transport` (`createApplePayMerchantValidation`). That transport is
 * already the host's own, so it is called as it is, recorded, and not handed
 * to the installed one.
 *
 * Browser-safe: no Node builtin, as the root entry requires.
 */

/** What a provider request is sent with — the fetch-shaped subset every site builds. */
export interface ProviderWireInit {
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly signal?: AbortSignal;
}

/**
 * One request on the wire, recorded: one call is one attempt.
 *
 * Only `signal` may differ from the init the transport was given: pass that
 * init on with a signal of your own. The client-certificate wire (Itaú, Apple
 * Pay) reads nothing else from it and sends the package's own method, headers
 * and body, so a header added here would reach every provider but those.
 */
export type ProviderWire = (url: string, init: ProviderWireInit) => Promise<Response>;

/**
 * The host's transport.
 *
 * It must never log or persist `init.headers`, `init.body` or an answer's
 * body: they carry bearer tokens, card and tax-id payloads and a buyer's
 * legacy notification record, and `wire` already records every exchange,
 * redacted. Its own outcome line (attempt, status, duration) is fine.
 */
export interface InstalledProviderTransport {
  /**
   * Send one provider request. Call `wire` once per attempt, with the init
   * given (a signal of the transport's own may replace the caller's), and
   * resolve with the answer the caller should read, of any status.
   *
   * A failed call REJECTS with the error the last `wire` call rejected with,
   * or with an error whose `cause` chain reaches it (a wrapper such as an
   * integration client's typed error), or with the caller's own abort reason.
   * The package reads that chain to tell a request that never left
   * (`ECONNREFUSED`: the walk fails over to the next gateway) from one whose
   * answer was lost (a timeout: possibly charged, so it is probed, never
   * failed over), and a deadline from an outage. An error that hides the
   * wire's is read as possibly charged.
   */
  send(url: string, init: ProviderWireInit, wire: ProviderWire): Promise<Response>;
  /**
   * `true` when the transport retries by itself: the package's own retry of a
   * pre-send network failure then makes ONE attempt, so retries never compound
   * and the host's retry policy is the only one.
   *
   * The host then owns EVERY retry of a request that never left: all of
   * `PRE_SEND_NETWORK_ERROR_CODES` (exported; `isPreSendNetworkError`), not only
   * the connect errors a generic client knows. `EHOSTUNREACH`, `ENETUNREACH`
   * and a refused TLS certificate included, or those are not retried at all.
   */
  readonly retries?: boolean;
}

let installed: InstalledProviderTransport | null = null;

/**
 * Put `transport` in front of every outbound provider request, or `null` to
 * remove it. Process-wide; call once at boot, before the first charge.
 */
export function installProviderTransport(transport: InstalledProviderTransport | null): void {
  installed = transport;
}

/** `request` sent through the installed transport, or straight on `wire` when none is. */
export function throughProviderTransport(url: string, init: ProviderWireInit, wire: ProviderWire): Promise<Response> {
  return installed ? installed.send(url, init, wire) : wire(url, init);
}

/** How many attempts the package's own pre-send retry makes: its default, or one when the transport retries itself. */
export function packageRetryAttempts(defaultAttempts: number): number {
  return installed?.retries === true ? 1 : defaultAttempts;
}
