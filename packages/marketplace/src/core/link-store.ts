import type { AdapterGrant, MarketplaceCredentials, OutboundResult } from "./adapter";
import { aloneBuying, singleFlightToken } from "./adapter-token";
import type { LinkGrant } from "./linking-port";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * A LINKED connection's secrets and tokens (FUT-5613).
 *
 * The sealed `credentials` blob of a linked connection holds the store's
 * refresh token and nothing of the app: the app's client id and secret are
 * the host's configuration (`appCredentials`), read at each use so a rotation
 * there reaches every store at once. The access token lives in the
 * engine's token cache only, like every other marketplace token.
 */

/** How a connection authenticates. */
export type MarketplaceAuthMode = "CREDENTIALS" | "LINKED";

/** The blob a linked connection stores, sealed. The empty app fields keep 1.x readers' shape. */
export function sealLink(ctx: EngineContext, refreshToken: string): string {
  return ctx.ports.secrets.seal(JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, refreshToken }));
}

/** A stored blob that cannot be used: it does not open, or holds nothing of ours. No retry helps; new credentials do. */
export class CredentialsUnopenedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CredentialsUnopenedError";
  }
}

/** What a sealed blob holds. Throws {@link CredentialsUnopenedError}, in the original's words, when it does not open. */
export function openBlob(ctx: EngineContext, sealed: string): unknown {
  try {
    return JSON.parse(ctx.ports.secrets.open(sealed));
  } catch (error) {
    throw new CredentialsUnopenedError(error instanceof Error ? error.message : String(error), { cause: error });
  }
}

/** The refresh token a linked connection's blob holds. Throws when it holds none, or will not open. */
export function openLinkRefreshToken(ctx: EngineContext, sealed: string): string {
  const parsed = openBlob(ctx, sealed);
  const token = typeof parsed === "object" && parsed !== null ? (parsed as { refreshToken?: unknown }).refreshToken : null;
  if (typeof token !== "string" || token === "") throw new CredentialsUnopenedError("The linked connection holds no refresh token.");
  return token;
}

/** The blob of a connection linked through the CENTRALIZED app (FUT-5798): no token of the store's; the app's speaks for it. */
export function sealAppLink(ctx: EngineContext): string {
  return ctx.ports.secrets.seal(JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, app: true }));
}

/** Whether a linked connection's blob is a centralized link. */
export function isAppLinkBlob(ctx: EngineContext, sealed: string): boolean {
  try {
    const parsed: unknown = JSON.parse(ctx.ports.secrets.open(sealed));
    return typeof parsed === "object" && parsed !== null && (parsed as { app?: unknown }).app === true;
  } catch {
    return false;
  }
}

/** The software's own app on this marketplace, or null when the host configured none. */
export async function appCredentialsOf(
  ctx: EngineContext,
  provider: MarketplaceProvider,
  environment: "SANDBOX" | "PRODUCTION",
): Promise<MarketplaceCredentials | null> {
  const port = ctx.ports.appCredentials;
  if (!port) return null;
  const credentials = await port(provider, environment);
  return credentials && credentials.clientId !== "" && credentials.clientSecret !== "" ? credentials : null;
}

/** Where a linked connection's access token sits in the cache: per store, never per app. */
export const linkTokenKey = (provider: string, environment: string, clientId: string): string =>
  `LINK:${provider}:${environment}:${clientId}`;

/** The row a token belongs to, and the sealed blob it was read with: the compare-and-set's version. */
interface LinkVersion {
  clientId: string;
  provider: string;
  sealed: string;
}

/**
 * Put a fresh access token in the cache, only while the connection still
 * holds the blob it was bought with: a grant a re-link replaced caches nothing.
 */
export async function cacheLinkToken(ctx: EngineContext, link: LinkVersion, key: string, grant: LinkGrant): Promise<boolean> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceIntegration.findUnique({
    where: { clientId_provider: { clientId: link.clientId, provider: link.provider } },
    select: { credentials: true },
  })) as { credentials: string } | null;
  if (row?.credentials !== link.sealed) return false;
  await setToken(ctx, key, grant);
  return true;
}

async function setToken(ctx: EngineContext, key: string, grant: LinkGrant): Promise<void> {
  const expiresAt = ctx.ports.clock.now().getTime() + Math.max(grant.expiresInSeconds, 1) * 1000;
  await ctx.tokens.set(key, { token: grant.accessToken, expiresAt });
}

/** Who a grant is for. */
interface LinkedConnection extends LinkVersion {
  clientId: string;
  provider: MarketplaceProvider;
  environment: "SANDBOX" | "PRODUCTION";
  refreshToken: string;
  app: MarketplaceCredentials;
}

/** Store a rotated refresh token back on the live connection, unless a re-link replaced the blob it was read with. */
async function storeRotated(ctx: EngineContext, link: LinkedConnection, refreshToken: string): Promise<boolean> {
  const db = await ctx.ports.db();
  const { count } = await db.marketplaceIntegration.updateMany({
    where: { clientId: link.clientId, provider: link.provider, authMode: "LINKED", archivedAt: null, credentials: link.sealed },
    data: { credentials: sealLink(ctx, refreshToken) },
  });
  return count > 0;
}

/**
 * The marketplace no longer honours the refresh token: the store must link
 * again. The connection reads FAILED, which is what the screen shows; a
 * connection linked again since the token was read is left alone.
 */
async function markLinkFailed(ctx: EngineContext, link: LinkedConnection): Promise<boolean> {
  const db = await ctx.ports.db();
  const { count } = await db.marketplaceIntegration.updateMany({
    where: { clientId: link.clientId, provider: link.provider, authMode: "LINKED", credentials: link.sealed },
    data: { status: "FAILED" },
  });
  if (count > 0) ctx.ports.publishChanged(link.clientId);
  return count > 0;
}

/** What a refresh that lost the race to a re-link answers: the caller reads the new link and tries again. */
const RELINKED: OutboundResult = { kind: "retry", reason: "the connection was linked again during the refresh" };

async function refreshOnce(ctx: EngineContext, link: LinkedConnection, key: string): Promise<{ token: string } | OutboundResult> {
  const linking = ctx.registry.get(link.provider)?.linking;
  if (!linking) return { kind: "refused", status: 0, message: "this marketplace links no store", own: true };
  const answer = await linking.refresh(
    { http: ctx.ports.http, credentials: link.app, environment: link.environment, now: ctx.ports.clock.now() },
    { refreshToken: link.refreshToken },
  );
  if (answer.kind === "retry") return answer;
  if (answer.kind === "refused") return (await markLinkFailed(ctx, link)) ? { ...answer, own: true } : RELINKED;
  const rotated = answer.value.refreshToken;
  if (rotated === null || rotated === link.refreshToken) {
    return (await cacheLinkToken(ctx, link, key, answer.value)) ? { token: answer.value.accessToken } : RELINKED;
  }
  // The new token is already in hand; a failed write costs a re-link only if
  // the marketplace also revoked the old one, so it is logged, never thrown.
  const stored = await storeRotated(ctx, link, rotated).catch((error: unknown) => {
    ctx.ports.logger.error(
      `marketplace.link: ${link.provider} rotated refresh token of ${link.clientId} not stored: ` +
        (error instanceof Error ? error.message : String(error)),
    );
    return null;
  });
  if (stored === false) return RELINKED;
  await setToken(ctx, key, answer.value);
  return { token: answer.value.accessToken };
}

/** The grant an outbound call of a linked connection is handed. */
export function linkGrant(ctx: EngineContext, link: LinkedConnection): AdapterGrant {
  const key = linkTokenKey(link.provider, link.environment, link.clientId);
  return {
    key,
    accessToken: async () => {
      // Refreshed only once expired, never early (iFood's homologation criteria, FUT-5984).
      const valid = async (): Promise<{ token: string } | null> => {
        const cached = await ctx.tokens.get(key);
        return cached && cached.expiresAt > ctx.ports.clock.now().getTime() ? { token: cached.token } : null;
      };
      // One refresh per connection at a time, in every process the cache is shared with (FUT-7701, FUT-9608).
      return (
        (await valid()) ??
        singleFlightToken(ctx.tokens, key, () => aloneBuying(ctx.tokens, key, async () => (await valid()) ?? refreshOnce(ctx, link, key)))
      );
    },
  };
}
