import type { TokenSigner } from "./token";

/**
 * The token a marketing mail's unsubscribe link and its `List-Unsubscribe`
 * header carry.
 *
 * An HMAC over `{userId, clientId, channel}`: it names one buyer's consent at
 * ONE store and can only REVOKE it, so a leaked or forwarded link can at worst
 * stop mail the buyer could stop themselves. No expiry on purpose: an old mail's
 * link must keep working (RFC 8058, and the LGPD's "revocable at any time").
 *
 * The key and its label are the host's, in the signer it passes.
 */

export interface UnsubscribeSubject {
  userId: string;
  clientId: string;
  channel: "EMAIL";
}

/** `<payload>.<mac>`, both base64url, URL-safe as they stand. */
export function signUnsubscribeToken(signer: TokenSigner, subject: UnsubscribeSubject): string {
  const payload = Buffer.from(JSON.stringify([subject.userId, subject.clientId, subject.channel])).toString("base64url");
  return signer.sign(payload);
}

/** The payload's three fields, or null for anything that is not `[userId, clientId, "EMAIL"]`. */
function subjectOf(payload: string): UnsubscribeSubject | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!Array.isArray(parsed) || parsed.length !== 3) return null;
    const [userId, clientId, channel] = parsed as unknown[];
    return typeof userId === "string" && typeof clientId === "string" && channel === "EMAIL" ? { userId, clientId, channel } : null;
  } catch {
    return null;
  }
}

/** The subject a genuine token names, or `null` for anything tampered, truncated or malformed. */
export function readUnsubscribeToken(signer: TokenSigner, token: string): UnsubscribeSubject | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  return signer.genuine(payload, signature) ? subjectOf(payload) : null;
}
