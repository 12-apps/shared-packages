/** The page-level words. The forms carry their own pack; this is the chrome. */
export interface AuthPagesCopy {
  login: {
    title: string;
    /** A line under the title. Optional: not every product wants one. */
    subtitle?: string;
    /**
     * The word between the two ways in — "ou". It sits UNDER the providers and
     * over the form, so it must read as a plain alternative rather than as an
     * introduction to whatever follows it.
     */
    providerDivider: string;
    /** "Don't have an account?" */
    signupPrompt: string;
    /** "Sign up" — the link text after the prompt. */
    signupLink: string;
  };
  signup: {
    title: string;
    subtitle?: string;
    providerDivider: string;
    /**
     * The link that brings the provider buttons back once an `emailFirst`
     * sign-up has moved on to the rest of the form (FUT-3806): `show` while they
     * are hidden, `hide` while they are shown. Optional so that a pack written
     * before it still type-checks; an `emailFirst` page without it falls back to
     * the Portuguese pack's words.
     */
    otherWays?: { show: string; hide: string };
    /** "Already have an account?" */
    loginPrompt: string;
    /** "Sign in" */
    loginLink: string;
  };
}

/**
 * Every Auth.js error code these pages can receive, mapped to a copy key.
 *
 * The list is Auth.js's, not this package's, which is exactly why it belongs to
 * a package rather than to each host: a host cannot know the set, and the ones
 * that guessed got four of nine.
 */
export const AUTH_ERROR_CODES = [
  "AccessDenied",
  "Configuration",
  "Verification",
  "OAuthSignin",
  "OAuthCallback",
  "OAuthAccountNotLinked",
  "OAuthCreateAccount",
  "EmailCreateAccount",
  "Callback",
  "CredentialsSignin",
  "SessionRequired",
] as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

/**
 * The sentence shown for each code, plus the catch-all for one not listed.
 *
 * `titles` is the alert's HEADING, and it is optional only for compatibility:
 * a notice reads badly without one. The two hosts this replaced both had one —
 * the storefront switched between "Cadastro necessário" and "Falha ao entrar"
 * on the code, the backoffice always said the latter — and collapsing them
 * onto a description-only Alert dropped it. `titleFallback` covers every code
 * a pack does not name individually.
 */
export type AuthErrorCopy = Record<AuthErrorCode, string> & {
  fallback: string;
  /**
   * The notice's dismiss, which carries a glyph and no visible text. Required
   * because the notice is closable BY DESIGN — the code lives in the URL, so
   * without a way out it never leaves the screen.
   */
  dismiss: string;
  titles?: Partial<Record<AuthErrorCode, string>>;
  titleFallback?: string;
};
