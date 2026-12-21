import type { LinkFailure } from "./linking";
import type { AppLinkCallContext, MarketplaceAppLinking, MarketplaceLinkAttemptDelegate } from "./linking-port";
import type { EngineContext } from "./ports";

/**
 * The authorization page a centralized linking attempt opens (FUT-7703).
 *
 * A marketplace with one portal for every store states `portalUrl` (iFood);
 * one that gives each attempt its own page states `portalUrlFor` (99Food's
 * `authorizationpage/getUrl`, valid 7 days) and, when it expires,
 * `portalUrlLifeMs`. The engine asks the page at Conectar, stores it on the
 * attempt, serves it, and asks a new one once it is past its life.
 */

/** What the page rules read of a centralized linking, ready to call. */
interface PageReady {
  linking: MarketplaceAppLinking;
  attempts: MarketplaceLinkAttemptDelegate;
  call: AppLinkCallContext;
}

/** What the page rules read of an attempt row. */
export interface AttemptPageRow {
  clientId: string;
  provider: string;
  verifier: string;
  /** The page this attempt opens, when the adapter gives each attempt its own. */
  verificationUrl?: string;
  /** When the attempt, and its page, were opened. */
  createdAt?: Date;
}

const refusedPage = (status: number | null, message: string | null): LinkFailure => ({
  kind: "refused",
  code: "MARKETPLACE_REFUSED",
  status,
  message,
});

/** The page an attempt serves: its own when the adapter gives one, else the static portal, as ever. */
export const servedPage = (linking: MarketplaceAppLinking, row: AttemptPageRow): string =>
  linking.portalUrlFor && row.verificationUrl ? row.verificationUrl : linking.portalUrl;

/** Whose attempt a page is asked for: named in the log line of an adapter that throws. */
type PageOwner = Pick<AttemptPageRow, "clientId" | "provider">;

/** An adapter that threw instead of answering: a bug, reported once by whoever asked. */
interface Thrown {
  kind: "thrown";
  error: unknown;
}

/**
 * The page a new attempt opens: the adapter's per-attempt page, asked now, or
 * the static portal. A refusal, a lost answer or a page that is not https is
 * the failure that opens no attempt. An adapter that THROWS is a bug, not a
 * refusal: it reaches the host's logger at error (and so its error tracker)
 * before the person is asked to try again.
 */
export async function attemptPage(ctx: EngineContext, ready: PageReady, owner: PageOwner): Promise<string | LinkFailure> {
  const page = await askPage(ready);
  return typeof page !== "string" && page.kind === "thrown" ? reportThrow(ctx, owner, page.error) : page;
}

/** The adapter's answer for a page, with a throw kept apart so it is reported exactly once. */
async function askPage(ready: PageReady): Promise<string | LinkFailure | Thrown> {
  if (!ready.linking.portalUrlFor) return ready.linking.portalUrl;
  const answer = await ready.linking.portalUrlFor(ready.call).catch((error: unknown): Thrown => ({ kind: "thrown", error }));
  if (answer.kind === "thrown" || answer.kind === "retry") return answer;
  if (answer.kind === "refused") return refusedPage(answer.status, answer.message);
  if (!isHttps(answer.value)) return refusedPage(null, "the authorization page is not https");
  return answer.value;
}

/** Report an adapter's throw to the host's logger at error, once, and answer the retry the person sees. */
function reportThrow(ctx: EngineContext, owner: PageOwner, error: unknown): LinkFailure {
  ctx.ports.logger.error(`marketplace.link: ${owner.provider} authorization page of ${owner.clientId} threw`, error);
  return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The attempt with a page still valid: a per-attempt page older than the
 * adapter's `portalUrlLifeMs` is asked again and stored on THAT attempt. A
 * renewal that fails keeps the old page for the next read, logged once: a
 * throw at error (a bug), a refusal or a lost answer at warn.
 */
export async function withFreshPage<R extends AttemptPageRow>(ctx: EngineContext, ready: PageReady, row: R): Promise<R> {
  const life = ready.linking.portalUrlLifeMs;
  if (!ready.linking.portalUrlFor || life === undefined || !row.createdAt) return row;
  const now = ready.call.now;
  if (now.getTime() - row.createdAt.getTime() < life) return row;
  const page = await askPage(ready);
  if (typeof page !== "string") {
    if (page.kind === "thrown") reportThrow(ctx, row, page.error);
    else {
      const why = page.kind === "retry" ? page.reason : page.code;
      ctx.ports.logger.warn(`marketplace.link: ${row.provider} authorization page of ${row.clientId} not renewed: ${why}`);
    }
    return row;
  }
  const data = { verificationUrl: page, verificationUrlComplete: page, createdAt: now };
  await ready.attempts.updateMany?.({ where: { clientId: row.clientId, provider: row.provider, verifier: row.verifier }, data });
  return { ...row, ...data };
}
