/**
 * The second way a failed download is told.
 *
 * With `autoDownload` on, `electron-updater` answers a check as soon as the
 * download STARTS, and hands the download back as `downloadPromise`. When it
 * fails the library emits `error`, which is the manager's `failed` state, and
 * then rejects that promise too. Left alone, the rejection is unhandled, and
 * `startCrashReporting` files a dropped connection as a crash.
 */

/** Chromium's `net::` errors that mean the connection went away. */
const LOST_CONNECTION: ReadonlySet<string> = new Set([
  "ERR_ADDRESS_UNREACHABLE",
  "ERR_CONNECTION_ABORTED",
  "ERR_CONNECTION_CLOSED",
  "ERR_CONNECTION_FAILED",
  "ERR_CONNECTION_REFUSED",
  "ERR_CONNECTION_RESET",
  "ERR_CONNECTION_TIMED_OUT",
  "ERR_CONTENT_LENGTH_MISMATCH",
  "ERR_EMPTY_RESPONSE",
  "ERR_HTTP2_PING_FAILED",
  "ERR_HTTP2_PROTOCOL_ERROR",
  "ERR_INCOMPLETE_CHUNKED_ENCODING",
  "ERR_INTERNET_DISCONNECTED",
  "ERR_NAME_NOT_RESOLVED",
  "ERR_NETWORK_CHANGED",
  "ERR_NETWORK_IO_SUSPENDED",
  "ERR_PROXY_CONNECTION_FAILED",
  "ERR_QUIC_PROTOCOL_ERROR",
  "ERR_TIMED_OUT",
  "ERR_TUNNEL_CONNECTION_FAILED",
]);

/** The same, as Node's sockets spell it in `code`. */
const LOST_SOCKET: ReadonlySet<string> = new Set([
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
]);

/** The two the library words itself, with no code to read. */
const LOST_REQUEST: ReadonlySet<string> = new Set([
  "Request has been aborted by the server",
  "Request timed out",
]);

/**
 * Whether a download failed because the machine's connection did.
 *
 * An allowlist, so an error nobody thought of counts as unexpected. A server
 * that answers with an error status, a checksum that does not match, a full
 * disk and a bad certificate are all unexpected.
 */
function lostConnection(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && LOST_SOCKET.has(code)) return true;
  const chromium = /^net::(ERR_[A-Z0-9_]+)/.exec(error.message)?.[1];
  return chromium === undefined ? LOST_REQUEST.has(error.message) : LOST_CONNECTION.has(chromium);
}

/** What this reads of `electron-updater`'s `UpdateCheckResult`; every part may be missing. */
interface StartedDownload {
  downloadPromise?: Promise<unknown> | null;
  cancellationToken?: { cancelled?: boolean };
}

/**
 * Take the rejection of the download a check started, if it started one.
 *
 * Not awaited: a check is over when the feed has answered, and the download
 * runs on through the updater's events. A lost connection and a cancelled
 * download end here, since the `error` event has already moved the state and a
 * host may retry. Anything else is thrown on, so it reaches the process's
 * `unhandledRejection` report exactly once: the `error` listener keeps only
 * `failed`, which would otherwise be the last trace of it.
 */
export function settleDownload(result: unknown): void {
  const started = result as StartedDownload | null | undefined;
  void started?.downloadPromise?.catch((error: unknown) => {
    if (started.cancellationToken?.cancelled === true || lostConnection(error)) return;
    throw error;
  });
}
