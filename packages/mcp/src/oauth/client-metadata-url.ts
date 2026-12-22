import { isIP } from "node:net";

import { ClientMetadataDocumentError } from "./client-metadata-errors";

/**
 * The URL half of Client ID Metadata Documents (FUT-4522): which `client_id`s are
 * URLs at all, the draft's rules for one, and the loopback redirect rule a native
 * client needs. Which addresses a server-side fetch may never reach (draft-03
 * §10.7 MUST) is `@12-apps/shared-helpers/requests/public-address`.
 */

/**
 * Whether `clientId` is shaped like a metadata-document URL rather than a
 * registered id. Registered ids are UUIDs, so the two can never collide.
 */
export function isClientIdMetadataUrl(clientId: string): boolean {
  return clientId.startsWith("https://");
}

/** Each rule of the draft (§3) with the reason it refuses, checked in order. */
const URL_RULES: ReadonlyArray<readonly [string, (url: URL, raw: string) => boolean]> = [
  ["client_id is not https", (url) => url.protocol !== "https:"],
  ["client_id carries credentials", (url) => Boolean(url.username || url.password)],
  ["client_id carries a fragment", (_url, raw) => raw.includes("#")],
  ["client_id has no path", (url) => url.pathname === "/" || url.pathname === ""],
  // `new URL` resolves dot segments away, so they are checked on the raw text.
  ["client_id has a dot segment", (url, raw) => hasDotSegment(raw.slice(url.origin.length))],
  ["client_id host is an IP address", (url) => isIP(url.hostname.replace(/^\[|\]$/g, "")) !== 0],
  // The client_id is compared byte for byte with the document's, so a URL the
  // parser would rewrite (case, default port, percent-encoding) is not the URL
  // it names.
  ["client_id is not in canonical form", (url, raw) => url.href !== raw],
];

function hasDotSegment(pathAndQuery: string): boolean {
  const path = pathAndQuery.split(/[?#]/, 1)[0] ?? "";
  return path.split("/").some((segment) => segment === "." || segment === "..");
}

/**
 * The URL rules of the draft (§3): https, a path, no fragment, no credentials, no
 * dot segments; and of this server: a host name, not an IP literal. A query is
 * discouraged by the draft but not forbidden, so it is allowed. Returns the
 * parsed URL, or throws naming the rule that failed.
 */
export function parseClientIdMetadataUrl(clientId: string): URL {
  let url: URL;
  try {
    url = new URL(clientId);
  } catch {
    throw new ClientMetadataDocumentError("client_id is not a URL");
  }
  const broken = URL_RULES.find(([, breaks]) => breaks(url, clientId));
  if (broken) throw new ClientMetadataDocumentError(broken[0]);
  return url;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function sameButPort(allowed: string, requested: URL): boolean {
  let candidate: URL;
  try {
    candidate = new URL(allowed);
  } catch {
    return false;
  }
  return (
    candidate.protocol === requested.protocol &&
    candidate.hostname === requested.hostname &&
    candidate.pathname === requested.pathname &&
    candidate.search === requested.search
  );
}

/**
 * RFC 8252 §7.3: a native app listens on an ephemeral loopback port, so a
 * loopback redirect URI matches on everything BUT the port. Applied only to a
 * metadata-document client, whose document cannot know the port in advance
 * (`https://claude.ai/oauth/claude-code-client-metadata` lists
 * `http://localhost/callback`); a registered client keeps the exact match.
 */
export function matchesLoopbackRedirectUri(registered: readonly string[], redirectUri: string): boolean {
  let requested: URL;
  try {
    requested = new URL(redirectUri);
  } catch {
    return false;
  }
  if (requested.protocol !== "http:" || !LOOPBACK_HOSTS.has(requested.hostname)) return false;
  if (requested.username || requested.password || requested.hash) return false;
  return registered.some((allowed) => sameButPort(allowed, requested));
}
