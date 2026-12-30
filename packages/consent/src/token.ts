import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The one signed-token helper: `<payload>.<mac>`, the MAC an HMAC-SHA256 in
 * base64url over `<label>:<payload>`, or over the payload alone when the label
 * is null. What the payload says, and when it expires, is each caller's.
 *
 * Both arguments are required: tokens already sit in mailboxes and cookies, so
 * a default here could silently stop them from verifying.
 */
export interface TokenSignerConfig {
  /** Read at every signature; throws when the host has none, so nothing is ever signed with an empty key. */
  secret: () => string;
  /** Keeps a token of one kind from passing as another under the same secret. */
  label: string | null;
}

export interface TokenSigner {
  sign(payload: string): string;
  /** True when `signature` is this payload's MAC, compared in constant time. */
  genuine(payload: string, signature: string): boolean;
}

export function createTokenSigner({ secret, label }: TokenSignerConfig): TokenSigner {
  const mac = (payload: string) =>
    createHmac("sha256", secret()).update(label === null ? payload : `${label}:${payload}`).digest("base64url");
  return {
    sign: (payload) => `${payload}.${mac(payload)}`,
    genuine: (payload, signature) => {
      const expected = Buffer.from(mac(payload));
      const given = Buffer.from(signature);
      // Length first: timingSafeEqual throws on a mismatch.
      return expected.length === given.length && timingSafeEqual(expected, given);
    },
  };
}
