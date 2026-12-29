/**
 * The password policy as types, apart from `password.ts` and its `node:crypto`:
 * the session of a phone app reads them, and a phone app has no Node types.
 */

/** Why a password was refused. Hosts map these to their own user-facing copy. */
export type PasswordPolicyViolation =
  | "too-short"
  | "too-long"
  | "needs-letter"
  | "needs-number"
  | "too-common";

export interface PasswordPolicy {
  /** Minimum length. Defaults to `MIN_PASSWORD_LENGTH`. */
  minLength?: number;
  /** Maximum length. Defaults to `MAX_PASSWORD_LENGTH`. */
  maxLength?: number;
  /** Require at least one letter. Defaults to `true`. */
  requireLetter?: boolean;
  /** Require at least one digit. Defaults to `true`. */
  requireNumber?: boolean;
  /**
   * Extra values to refuse outright, compared case-insensitively. A host passes
   * the things it knows are guessable in ITS product — the store's own name,
   * the product name — which this package cannot know.
   */
  denyList?: readonly string[];
}
