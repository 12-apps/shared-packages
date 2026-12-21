import type { AdapterGrant, MarketplaceCredentials } from "./adapter";
import { appCredentialsOf, isAppLinkBlob, linkGrant, openLinkRefreshToken, type MarketplaceAuthMode } from "./link-store";
import { assertMerchantFree } from "./merchant-claim";
import type { EngineContext, MarketplaceDb } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The (tenant, marketplace) connection repository .
 *
 * Nothing here ever returns the credential blob. The read every surface uses
 * answers whether a connection EXISTS and how it is configured, never what it
 * is configured with. The one opening read is {@link resolveIngestionTarget},
 * which the webhook path needs and nobody else calls.
 */

/** A connection as every read surface sees it: no secrets, ever. */
export interface MarketplaceIntegrationView {
  provider: MarketplaceProvider;
  enabled: boolean;
  environment: "SANDBOX" | "PRODUCTION";
  status: "UNVERIFIED" | "VERIFIED" | "FAILED";
  externalMerchantId: string | null;
  autoAccept: boolean;
  /**
   * Whether the marketplace's DISPATCHED and CONCLUDED events move the order
   * forward here (FUT-4653). Always set by this version; optional in the type
   * so a view built by hand against 1.x still compiles.
   */
  followStatus?: boolean;
  ackSlaSeconds: number;
  /**
   * Whether the store has a usable connection — i.e. whether secrets are on
   * file at all. Named for the STATE rather than for the blob behind it: the
   * only fact anyone needs about a stored secret is that one exists, and it is
   * the only one that can be answered without disclosing it.
   */
  connected: boolean;
  lastEventAt: Date | null;
  lastVerifiedAt: Date | null;
  /** Archived connections ingest nothing; null while live. */
  archivedAt: Date | null;
  /**
   * How the connection authenticates (FUT-5613): CREDENTIALS, the store's own
   * app; LINKED, the software's app the store authorized. Always set by this
   * version; optional in the type so a view built by hand against 1.x compiles.
   */
  authMode?: MarketplaceAuthMode;
}

interface IntegrationRow {
  provider: string;
  enabled: boolean;
  environment: string;
  status: string;
  externalMerchantId: string | null;
  autoAccept: boolean;
  followStatus?: boolean;
  ackSlaSeconds: number;
  credentials: string;
  lastEventAt: Date | null;
  lastVerifiedAt: Date | null;
  archivedAt: Date | null;
  authMode?: string;
}

const VIEW_SELECT = {
  provider: true,
  enabled: true,
  environment: true,
  status: true,
  externalMerchantId: true,
  autoAccept: true,
  followStatus: true,
  ackSlaSeconds: true,
  credentials: true,
  lastEventAt: true,
  lastVerifiedAt: true,
  archivedAt: true,
  authMode: true,
} as const;

function toView(row: IntegrationRow): MarketplaceIntegrationView {
  return {
    provider: row.provider as MarketplaceProvider,
    enabled: row.enabled,
    environment: row.environment as MarketplaceIntegrationView["environment"],
    status: row.status as MarketplaceIntegrationView["status"],
    externalMerchantId: row.externalMerchantId,
    autoAccept: row.autoAccept,
    followStatus: row.followStatus ?? true,
    ackSlaSeconds: row.ackSlaSeconds,
    connected: row.credentials !== "",
    lastEventAt: row.lastEventAt,
    lastVerifiedAt: row.lastVerifiedAt,
    archivedAt: row.archivedAt ?? null,
    authMode: row.authMode === "LINKED" ? "LINKED" : "CREDENTIALS",
  };
}

/**
 * This store's marketplace connections, secrets withheld: the live ones, or
 * with `includeArchived` the archived too; `providers` narrows to those ids.
 */
export async function listMarketplaceIntegrations(
  ctx: EngineContext,
  clientId: string,
  options: { providers?: readonly string[]; includeArchived?: boolean } = {},
): Promise<MarketplaceIntegrationView[]> {
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceIntegration.findMany({
    where: {
      clientId,
      ...(options.providers ? { provider: { in: [...options.providers] } } : {}),
      ...(options.includeArchived ? {} : { archivedAt: null }),
    },
    select: VIEW_SELECT,
    orderBy: { provider: "asc" },
  })) as IntegrationRow[];
  return rows.map(toView);
}

/** What a save may change. Absent keys leave their column alone. */
export interface SaveMarketplaceIntegrationInput {
  clientId: string;
  provider: MarketplaceProvider;
  enabled?: boolean;
  environment?: "SANDBOX" | "PRODUCTION";
  externalMerchantId?: string | null;
  autoAccept?: boolean;
  /** Whether the marketplace's DISPATCHED and CONCLUDED events move the order forward here. New connections: true. */
  followStatus?: boolean;
  ackSlaSeconds?: number;
  /**
   * The secrets, when the operator re-entered them. Absent means "leave the
   * stored blob alone", which is what makes it possible to flip `autoAccept`
   * without retyping a client secret nobody can read back off the screen.
   */
  credentials?: MarketplaceCredentials;
}

/**
 * Create or update a store's connection to one marketplace.
 *
 * An upsert on `(clientId, provider)` — the row IS the connection, so there is
 * no separate "connect" and "edit". A CREATE with no credentials stores the
 * empty blob rather than refusing: a merchant mid-homologation has a merchant
 * id and no secrets for weeks, and that half-connected state is exactly what
 * the screen exists to show them.
 *
 * Re-entering credentials resets `status` to UNVERIFIED. The stored status is a
 * claim about a specific secret; carrying VERIFIED across a credential change
 * would assert that a probe which never ran had passed.
 *
 * A merchant id another store's live connection holds is refused with
 * `MarketplaceMerchantTakenError`: the app's webhook routes by it.
 */
export async function saveMarketplaceIntegration(
  ctx: EngineContext,
  input: SaveMarketplaceIntegrationInput,
  db: MarketplaceDb,
): Promise<MarketplaceIntegrationView> {
  await assertMerchantFree(db, input.clientId, input.provider, input.externalMerchantId);
  const sealed = input.credentials
    ? ctx.ports.secrets.seal(JSON.stringify(input.credentials))
    : undefined;
  const mutable = {
    ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
    ...(input.environment === undefined ? {} : { environment: input.environment }),
    ...(input.externalMerchantId === undefined
      ? {}
      : { externalMerchantId: input.externalMerchantId }),
    ...(input.autoAccept === undefined ? {} : { autoAccept: input.autoAccept }),
    ...(input.followStatus === undefined ? {} : { followStatus: input.followStatus }),
    ...(input.ackSlaSeconds === undefined ? {} : { ackSlaSeconds: input.ackSlaSeconds }),
    // Typed credentials make the connection the store's own app again.
    ...(sealed === undefined ? {} : { credentials: sealed, status: "UNVERIFIED", authMode: "CREDENTIALS" }),
  };
  const row = (await db.marketplaceIntegration.upsert({
    where: { clientId_provider: { clientId: input.clientId, provider: input.provider } },
    create: {
      clientId: input.clientId,
      provider: input.provider,
      credentials: sealed ?? "",
      ackSlaSeconds: ctx.ports.defaultAckSlaSeconds,
      ...mutable,
    },
    update: mutable,
    select: VIEW_SELECT,
  })) as IntegrationRow;
  return toView(row);
}

/** What the ingestion path needs to know about a store's connection. */
export interface IngestionTarget {
  enabled: boolean;
  autoAccept: boolean;
  /** Whether lifecycle events move the order forward (FUT-4653). */
  followStatus: boolean;
  ackSlaSeconds: number;
  webhookSecret: string | null;
  /** The merchant the store connected; a fetched order naming another is refused. */
  externalMerchantId: string | null;
}

/**
 * The merchant id a store's live connection states, read alone: no
 * credentials are opened. Null when it states none, or when there is no live
 * connection (archived or absent).
 */
export async function connectionMerchantId(
  ctx: EngineContext,
  clientId: string,
  provider: MarketplaceProvider,
): Promise<string | null> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceIntegration.findUnique({
    where: { clientId_provider: { clientId, provider } },
    select: { externalMerchantId: true, archivedAt: true },
  })) as { externalMerchantId: string | null; archivedAt: Date | null } | null;
  return row && !row.archivedAt ? (row.externalMerchantId ?? null) : null;
}

/**
 * The connection a delivery belongs to, plus the two things the webhook path
 * needs from it: the shared secret to verify against, and whether the store has
 * the connection ON.
 *
 * A DISABLED connection still resolves. The caller decides what to do with that
 * (it stores the event and does not ingest it), and it must be able to tell
 * "this store turned the channel off" apart from "this store has no channel",
 * because only one of them is a misconfiguration worth shouting about.
 */
export async function resolveIngestionTarget(
  ctx: EngineContext,
  clientId: string,
  provider: MarketplaceProvider,
): Promise<IngestionTarget | null> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceIntegration.findUnique({
    where: { clientId_provider: { clientId, provider } },
    select: {
      enabled: true,
      autoAccept: true,
      followStatus: true,
      ackSlaSeconds: true,
      credentials: true,
      archivedAt: true,
      externalMerchantId: true,
      authMode: true,
      environment: true,
    },
  })) as {
    authMode?: string;
    environment?: string;
    externalMerchantId: string | null;
    enabled: boolean;
    autoAccept: boolean;
    followStatus?: boolean;
    ackSlaSeconds: number;
    credentials: string;
    archivedAt: Date | null;
  } | null;
  // An archived connection is no connection: its deliveries are refused.
  if (!row || row.archivedAt) return null;
  return {
    enabled: row.enabled,
    autoAccept: row.autoAccept,
    followStatus: row.followStatus ?? true,
    ackSlaSeconds: row.ackSlaSeconds,
    externalMerchantId: row.externalMerchantId ?? null,
    // An unopenable blob must not read as "no secret configured" — that would
    // turn a key-rotation problem into an endpoint that accepts unsigned
    // deliveries. The secrets port throws instead, and the caller answers 401.
    webhookSecret: await webhookSecretOf(ctx, provider, row),
  };
}

/**
 * The key a connection's deliveries are verified against: the store's own,
 * or, for a linked connection, the software's app's (FUT-5613). A linked
 * connection whose app is no longer configured THROWS, like a blob that will
 * not open: it must never read as "no secret, accept unsigned".
 */
async function webhookSecretOf(
  ctx: EngineContext,
  provider: MarketplaceProvider,
  row: { credentials: string; authMode?: string; environment?: string },
): Promise<string | null> {
  if (row.authMode !== "LINKED") {
    return row.credentials === "" ? null : openCredentials(ctx, row.credentials).webhookSecret;
  }
  const app = await appCredentialsOf(ctx, provider, environmentOf(row.environment));
  if (!app) throw new Error(`No app credentials are configured for ${provider}.`);
  // The marketplace signs with the app's client secret unless the host names another key.
  const secret = app.webhookSecret || app.clientSecret;
  if (!secret) throw new Error(`No webhook key is configured for ${provider}.`);
  return secret;
}

export const environmentOf = (value: string | undefined): "SANDBOX" | "PRODUCTION" =>
  value === "PRODUCTION" ? "PRODUCTION" : "SANDBOX";

/**
 * Open a stored credential set.
 *
 * Throws on a ciphertext that will not open, by way of the host's secrets port
 * — which is the right outcome and not a hypothetical: a row written under a
 * key that has since rotated cannot be used to talk to anyone, and treating it
 * as "no credentials" would silently turn a KEY problem into a connection that
 * looks merely unconfigured.
 */
function openCredentials(
  ctx: EngineContext,
  sealed: string,
): MarketplaceCredentials {
  const parsed: unknown = JSON.parse(ctx.ports.secrets.open(sealed));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Stored marketplace credentials are not an object.");
  }
  const record = parsed as Partial<MarketplaceCredentials>;
  return {
    clientId: String(record.clientId ?? ""),
    clientSecret: String(record.clientSecret ?? ""),
    webhookSecret: record.webhookSecret ? String(record.webhookSecret) : null,
  };
}

/** Stamp the connection's liveness marker. Best-effort; never blocks ingestion. */
export async function markMarketplaceEventSeen(
  db: MarketplaceDb,
  clientId: string,
  provider: MarketplaceProvider,
  at: Date,
): Promise<void> {
  await db.marketplaceIntegration.updateMany({
    where: { clientId, provider },
    data: { lastEventAt: at },
  });
}

/** What the outbound engine needs to talk to a marketplace for one store. */
export interface OutboundConnection {
  environment: "SANDBOX" | "PRODUCTION";
  credentials: MarketplaceCredentials;
  /** A linked connection's token source (FUT-5613); absent for the store's own credentials. */
  grant?: AdapterGrant;
  /** The merchant the connection names (FUT-7701), handed to every call as `AdapterCallContext.merchantId`; absent when it names none. */
  merchantId?: string;
}

/**
 * The opened connection for one (tenant, marketplace), or null when there is
 * no connection or no credentials on file. Throws when the stored blob will
 * not open — the outbound engine records that as a failure rather than
 * mistaking a key problem for an unconfigured store.
 */
export async function readOutboundConnection(
  ctx: EngineContext,
  clientId: string,
  provider: MarketplaceProvider,
): Promise<OutboundConnection | null> {
  return (await readSealedOutboundConnection(ctx, clientId, provider))?.connection ?? null;
}

/**
 * {@link readOutboundConnection}, with the sealed blob it was opened from: a
 * caller that stamps the connection afterwards (`./fetch-order.ts`) guards
 * the stamp on it, so a call made with credentials since replaced never
 * judges the new ones. The blob never reaches an adapter.
 */
export async function readSealedOutboundConnection(
  ctx: EngineContext,
  clientId: string,
  provider: MarketplaceProvider,
): Promise<{ connection: OutboundConnection; sealed: string } | null> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceIntegration.findUnique({
    where: { clientId_provider: { clientId, provider } },
    select: { environment: true, credentials: true, authMode: true, externalMerchantId: true },
  })) as { environment: string; credentials: string; authMode?: string; externalMerchantId?: string | null } | null;
  if (!row || row.credentials === "") return null;
  const sealed = row.credentials;
  const environment = environmentOf(row.environment);
  // The store's id at the marketplace rides with every call (FUT-7701); a connection naming none hands no key at all.
  const merchant = merchantOf(row.externalMerchantId);
  if (row.authMode !== "LINKED") return { connection: { environment, credentials: openCredentials(ctx, sealed), ...merchant }, sealed };
  // Linked: the software's app speaks for the store, with the store's refresh token.
  const app = await appCredentialsOf(ctx, provider, environment);
  if (!app) throw new Error(`No app credentials are configured for ${provider}.`);
  // Linked through the CENTRALIZED app (FUT-5798): the app's own token speaks for every store that authorized it.
  if (isAppLinkBlob(ctx, sealed)) return { connection: { environment, credentials: app, ...merchant }, sealed };
  const refreshToken = openLinkRefreshToken(ctx, sealed);
  const link = { clientId, provider, environment, refreshToken, app, sealed };
  return { connection: { environment, credentials: app, grant: linkGrant(ctx, link), ...merchant }, sealed };
}

/** `{ merchantId }` when the connection names a merchant, else nothing: never an empty id. */
const merchantOf = (id: string | null | undefined): { merchantId?: string } =>
  typeof id === "string" && id.trim() !== "" ? { merchantId: id } : {};
