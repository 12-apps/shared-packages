/**
 * Signing one access token for a surface, the same way for every grant, with the
 * host's own claims ({@link McpOauthContext.accessTokenClaims}) asked at each issue.
 */
import { signAccessToken } from "./access-token";
import type { McpOauthContext } from "./context";

/** Who and what one access token is issued for. */
interface AccessTokenIssue {
  email: string;
  subject: string;
  clientId: string;
  scopes: string[];
  refreshTokenHash: string;
}

/** The host's claims for one issue; none when it configured none. */
export async function hostClaimsFor(
  context: McpOauthContext,
  { email, subject, clientId, scopes }: Omit<AccessTokenIssue, "refreshTokenHash">,
): Promise<Readonly<Record<string, string>> | undefined> {
  return context.accessTokenClaims?.({ email, subject, clientId, scopes });
}

/** Sign one access token for this surface, the same way for every grant. */
export async function issueAccessToken(
  context: McpOauthContext,
  origin: string,
  issue: AccessTokenIssue,
  claims: Readonly<Record<string, string>> | undefined,
): Promise<string | null> {
  return signAccessToken(context.signingKey, {
    ...issue,
    ...(claims ? { claims } : {}),
    origin,
    resourcePath: context.resourcePath,
    issuerPath: context.issuerPath,
    ttlSeconds: context.accessTokenTtlSeconds,
  });
}

/** A retry inside the grace window: the stored successor, with claims asked now. */
export async function issueForSuccessor(
  context: McpOauthContext,
  origin: string,
  issue: AccessTokenIssue,
): Promise<string | null> {
  return issueAccessToken(context, origin, issue, await hostClaimsFor(context, issue));
}
