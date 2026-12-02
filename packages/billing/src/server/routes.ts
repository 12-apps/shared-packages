import type { WireRequest, WireResponse, WireRoute } from "@12-apps/wiring";

import { ProviderRequestError } from "@12-apps/payments-backend";

import { BillingConfigError } from "../errors";
import {
  createCardVault,
  type CardVaultDeps,
  type VaultCompletion,
  type VaultRejection,
} from "./vault";
import type { InstrumentCard } from "./ports";
import type { PurchaseLog } from "./purchase-ports";

/**
 * The card-on-file HTTP surface (FUT-340), as framework-neutral descriptors.
 *
 * Four endpoints over one flow: read the cards, open a vault session, finish
 * one, and take them all off file. They are declared here rather than written
 * once per host because the *shape* is not negotiable — the ownership check
 * that makes `complete` safe lives in `createCardVault`, and a host that
 * re-implemented the transport would be re-implementing which value reaches
 * `reference`.
 *
 * ## What a host still owns
 *
 * - **The guard.** Nothing below authenticates anybody. The host mounts these
 *   behind its own resolution and hands the resolved owner in as the actor,
 *   which is also what keeps the authorization written where a coverage gate
 *   can read it — in the host's own route file, not behind a helper.
 * - **Every sentence.** `copy` is REQUIRED and has no defaults. A default in
 *   the origin platform's language reads as finished to the next one right up
 *   until it reaches a user, and the status codes travel with the sentences
 *   because "is an unconfigured platform a 503 or a 501" is the same kind of
 *   decision.
 * - **The envelope.** A handler answers `{ status, body }`; wrapping that in
 *   the host's own response shape is the host's adapter. Failure bodies are
 *   always `{ message }`, so an adapter can map any 4xx/5xx from this surface
 *   onto its own error type without inspecting the route.
 */

/** One refusal, in the host's words and with the host's status. */
export interface HttpRefusal {
  status: number;
  message: string;
}

/** Every sentence this surface can produce. Required — see the module doc. */
export interface BillingApiCopy {
  /** Why a vault session could not be opened, by reason. */
  rejections: Readonly<Record<VaultRejection, HttpRefusal>>;
  /**
   * The provider would not co-operate with a removal AND a retry could
   * plausibly fix it — everything permanent has already dropped the pointer,
   * so this sentence should ask for exactly that.
   */
  detachFailed: HttpRefusal;
  /** The request carried no usable vault session id. */
  invalidSession: HttpRefusal;
  /**
   * The provider's own answer while saving a card (FUT-5999): `refused` for a
   * card it will not keep (a decline, a 3DS demand a server cannot run),
   * `unreachable` for a failure a retry may clear. Optional, so a host that
   * has not worded them keeps the old behaviour: the error propagates.
   */
  cardFailed?: { refused: HttpRefusal; unreachable: HttpRefusal };
}

/**
 * What a copy field takes once its words can follow a reader.
 *
 * Declared here rather than imported from `@12-apps/i18n`: this package must
 * stay liftable into a repo that has never heard of it, so the two agree
 * STRUCTURALLY and nothing forces the dependency. The context is deliberately
 * loose — `WireRequest.locale` is a raw tag off the wire, unnarrowed — because
 * matching it is the host resolver's job, not this package's.
 */
export type BillingCopyResolver<T> = (context: {
  readonly locale?: string | null;
}) => T;
export type BillingCopySource<T> = T | BillingCopyResolver<T>;

/**
 * The copy a field is offering, at the moment it is needed.
 *
 * Call this inside the HANDLER, never in `createApiBilling`'s body: the routes
 * are assembled once at the host's mount, so a value read there answers every
 * later request in whichever language the process started with — and a
 * single-locale host cannot tell the difference.
 */
export function copyOf(
  config: { copy: BillingCopySource<BillingApiCopy> },
  locale?: string,
): BillingApiCopy {
  const source = config.copy;
  return typeof source === "function"
    ? (source as BillingCopyResolver<BillingApiCopy>)({ locale })
    : source;
}

/** Whoever the host resolved. The owner id is the only thing this surface reads. */
export interface BillingActor {
  /** Scopes every read and write below; the host's guard produced it. */
  ownerId: string;
}

export interface BillingApiConfig extends CardVaultDeps {
  /**
   * Every sentence this surface can produce — REQUIRED, no default.
   *
   * A pack, or a RESOLVER for a host whose tenants do not share a language.
   * Read it through {@link copyOf} inside the handler that needs a sentence.
   */
  copy: BillingCopySource<BillingApiCopy>;
  /**
   * Where a provider's answer is reported before it is worded (FUT-6076): an
   * unexpected error is always reported, even when the owner reads a
   * friendly sentence instead of "internal error". The host passes the logger
   * its wiring scoped to this package's `billing` namespace, so the line
   * reaches the error reporter. A refusal of the person's card logs at `warn`,
   * a provider a retry may reach at `error`.
   */
  logger?: PurchaseLog;
}

const REJECTIONS: readonly VaultRejection[] = [
  "no-platform-account",
  "no-subscription",
  "provider-cannot-vault",
];

function assertRefusal(what: string, refusal: HttpRefusal | undefined): void {
  if (!refusal)
    throw new BillingConfigError(
      `copy.${what}`,
      "is required; this surface ships no default copy.",
    );
  if (
    !Number.isInteger(refusal.status) ||
    refusal.status < 400 ||
    refusal.status > 599
  ) {
    throw new BillingConfigError(
      `copy.${what}.status`,
      "must be a 4xx or 5xx status code.",
    );
  }
  if (refusal.message.trim() === "") {
    throw new BillingConfigError(
      `copy.${what}.message`,
      "must not be blank — a refusal with no words is a 500.",
    );
  }
}

/**
 * Every sentence present and usable — asked at the MOUNT, against the
 * resolver's DEFAULT rendering.
 *
 * `copyOf(config)` is called with no locale deliberately. A host that forgot a
 * sentence must still fail at ASSEMBLY, where a reviewer sees it, rather than
 * on the one request that happens to need the missing refusal.
 *
 * What this cannot check is a resolver whose OTHER language is incomplete: it
 * sees one rendering, and asking for every canonical tag here would make this
 * package know the locale list, which is exactly the dependency the mirrored
 * `BillingCopySource` exists to avoid. A cross-locale parity assertion is the
 * tool for that, and it belongs to whoever wrote the pack.
 */
function assertCopy(copy: BillingApiCopy | undefined): void {
  if (!copy)
    throw new BillingConfigError(
      "copy",
      "is required; this surface ships no default copy.",
    );
  for (const rejection of REJECTIONS)
    assertRefusal(`rejections.${rejection}`, copy.rejections?.[rejection]);
  assertRefusal("detachFailed", copy.detachFailed);
  assertRefusal("invalidSession", copy.invalidSession);
  if (copy.cardFailed) {
    assertRefusal("cardFailed.refused", copy.cardFailed.refused);
    assertRefusal("cardFailed.unreachable", copy.cardFailed.unreachable);
  }
}

function refuse(refusal: HttpRefusal): WireResponse {
  return { status: refusal.status, body: { message: refusal.message } };
}

/** A non-empty string field of the body, or undefined. */
function textOf(body: object, key: "sessionId" | "token"): string | undefined {
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * What the browser hands back to finish vaulting, or null when the body
 * carried neither.
 *
 * A session id (a provider that vaults through a session, like Stripe's
 * SetupIntent) and/or the instrument the browser minted (`token`: PagBank's
 * encrypted card, Stripe's `pm_`), FUT-5999. Which one a provider needs is the
 * adapter's to enforce; this only refuses a body that carries nothing.
 */
function completionOf(body: unknown): VaultCompletion | null {
  if (typeof body !== "object" || body === null) return null;
  const sessionId = textOf(body, "sessionId");
  const token = textOf(body, "token");
  if (!sessionId && !token) return null;
  return { ...(sessionId ? { sessionId } : {}), ...(token ? { token } : {}) };
}

type CardVaultApi = ReturnType<typeof createCardVault>;

/**
 * The provider's answer as a refusal with words, or null to let it propagate
 * (FUT-5999): a card the provider refused, or one it could not be reached
 * for, is an answer the owner reads — never "internal error".
 */
function providerRefusal(
  config: BillingApiConfig,
  error: unknown,
  locale: string | undefined,
  permanent: HttpRefusal | undefined,
): { answer: WireResponse; error: ProviderRequestError } | null {
  if (!(error instanceof ProviderRequestError)) return null;
  const failed = copyOf(config, locale).cardFailed;
  const refusal = error.options.retriable ? failed?.unreachable : permanent;
  return refusal ? { answer: refuse(refusal), error } : null;
}

/**
 * One line per worded refusal, so the provider's reason survives the friendly
 * sentence (FUT-6076). What it carries is the provider's own account — its
 * name, the HTTP status, its code and its message — never the request: the
 * card travels encrypted in the body, and `ProviderRequestError.options.request`
 * and `body` are deliberately left out. A refusal of the person's card is
 * `warn`; a provider a retry may reach is `error`. Both reach the reporter.
 */
function reportRefusal(
  config: BillingApiConfig,
  operation: VaultOperation,
  error: ProviderRequestError,
): void {
  const { httpStatus, providerCode, retriable } = error.options;
  const facts = [
    `provider=${error.provider}`,
    `status=${httpStatus ?? "none"}`,
    `code=${providerCode ?? "none"}`,
    `retriable=${retriable === true}`,
  ].join(" ");
  const line = `card ${operation} refused by the provider: ${facts}: ${error.message}`;
  if (retriable) config.logger?.error(line);
  else config.logger?.warn(line);
}

type VaultOperation = "session" | "complete";

/** Run a vault step; a provider's answer becomes its worded refusal, anything else propagates. */
async function orRefusal<T>(
  config: BillingApiConfig,
  step: {
    operation: VaultOperation;
    locale: string | undefined;
    permanent: HttpRefusal | undefined;
  },
  run: () => Promise<T>,
): Promise<{ value: T } | { refused: WireResponse }> {
  try {
    return { value: await run() };
  } catch (error) {
    const refused = providerRefusal(config, error, step.locale, step.permanent);
    // Anything not worded propagates to the host's catch-all, which reports it.
    if (!refused) throw error;
    reportRefusal(config, step.operation, refused.error);
    return { refused: refused.answer };
  }
}

async function beginSessionWith(
  config: BillingApiConfig,
  vault: CardVaultApi,
  request: WireRequest<BillingActor>,
): Promise<WireResponse> {
  const copy = copyOf(config, request.locale);
  // A connection that cannot equip the browser (PagBank with no public key)
  // is the same state as an acquirer with no vault: an operator fixes it.
  const step = await orRefusal(
    config,
    {
      operation: "session",
      locale: request.locale,
      permanent: copy.rejections["provider-cannot-vault"],
    },
    () => vault.begin(request.actor.ownerId),
  );
  if ("refused" in step) return step.refused;
  if (!step.value.ok) return refuse(copy.rejections[step.value.rejection]);
  return { status: 200, body: step.value.start };
}

/** The refusal to answer, or null once the card is stored (the caller answers the list). */
async function completeSessionWith(
  config: BillingApiConfig,
  vault: CardVaultApi,
  request: WireRequest<BillingActor>,
): Promise<WireResponse | null> {
  const copy = copyOf(config, request.locale);
  const completion = completionOf(request.body);
  if (!completion) return refuse(copy.invalidSession);
  const step = await orRefusal(
    config,
    {
      operation: "complete",
      locale: request.locale,
      permanent: copy.cardFailed?.refused,
    },
    () => vault.complete(request.actor.ownerId, completion),
  );
  if ("refused" in step) return step.refused;
  return step.value.ok ? null : refuse(copy.rejections[step.value.rejection]);
}

export function createApiBilling(config: BillingApiConfig): {
  routes: readonly WireRoute<BillingActor>[];
} {
  assertCopy(copyOf(config));
  const vault = createCardVault(config);

  async function cardsOf(ownerId: string): Promise<readonly InstrumentCard[]> {
    return config.instruments.listCards(ownerId);
  }

  /** Every write answers with the resulting list, so a screen needs one call. */
  async function cardList(ownerId: string): Promise<WireResponse> {
    return { status: 200, body: { cards: await cardsOf(ownerId) } };
  }

  const beginSession = (
    request: WireRequest<BillingActor>,
  ): Promise<WireResponse> => beginSessionWith(config, vault, request);
  const completeSession = async (
    request: WireRequest<BillingActor>,
  ): Promise<WireResponse> => {
    const answer = await completeSessionWith(config, vault, request);
    return answer ?? cardList(request.actor.ownerId);
  };

  async function forgetCards(
    request: WireRequest<BillingActor>,
  ): Promise<WireResponse> {
    // The only failure left by the time this returns false is one a retry can
    // actually clear — everything permanent has already dropped the pointer.
    if (!(await vault.forgetAll(request.actor.ownerId)).ok) {
      return refuse(copyOf(config, request.locale).detachFailed);
    }
    return cardList(request.actor.ownerId);
  }

  return {
    routes: [
      {
        method: "GET",
        path: "/card",
        // Display metadata only. The provider-side vault references are never
        // selected by the store's `listCards`, so a screen cannot leak an
        // identifier it was never given.
        handle: async (request) => cardList(request.actor.ownerId),
      },
      {
        method: "POST",
        path: "/card/session",
        // The response carries a publishable key and a single-use client
        // secret. Both are meant to reach the browser — that is what they are
        // for — and neither is a credential: the client secret authorises
        // confirming ONE session and nothing else.
        handle: beginSession,
      },
      {
        method: "POST",
        path: "/card",
        // Takes ONE field, the session id, and that id is attacker-controlled:
        // it names an object at the provider rather than in the host's
        // database. What makes it safe is in `createCardVault`.
        handle: completeSession,
      },
      {
        method: "DELETE",
        path: "/card",
        // Carries NO body and names no card: the owner asks for "my card" and
        // the server resolves which rows that is, which is what keeps one owner
        // from deleting another's instrument by id. Idempotent, so it answers
        // with the (empty) list rather than a 404.
        handle: forgetCards,
      },
    ],
  };
}
