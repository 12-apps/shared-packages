/**
 * The React layer of `@12-apps/auth`.
 *
 * Separate from the root entry because the root is framework-free: a Node host
 * that only needs `createApiAuth` never pulls React in through a barrel it did
 * not ask for.
 */
export { createWebAuth, sameOriginCallbackUrl } from "./create-web-auth";
export { parseSignInUrl } from "./password-signin";
export type { PasswordSignInResult } from "./password-signin";
export { createEmailAuth } from "./create-email-auth";
export type {
  AccountSecurityData,
  EmailAuth,
  EmailAuthClientResult,
  EmailAuthConfig,
  SignUpClientData,
  VerifyEmailClientData,
} from "./create-email-auth";
export { createSessionAuth } from "./session-auth";
export type { SessionAuth, SessionAuthConfig } from "./session-auth";
export type { OpenSignIn, PageLocation, SignInOutcome, SignInRequest } from "./sign-in-handoff";
export { useAuthAction } from "./use-auth-action";
export type { AuthAction, AuthActionState } from "./use-auth-action";
export { CREDENTIALS_PROVIDER_ID } from "../credentials-provider-id";
export type { EmailAuthFailure, EmailAuthSettings } from "../email-credentials/types";
export type {
  Session,
  SessionContextValue,
  SessionStatus,
  SessionUser,
  WebAuth,
  WebAuthConfig,
} from "./create-web-auth";

/**
 * The screens, the settings screen and the whole pages.
 *
 * ONE react entry point, as report-builder has one. These were three separate
 * subpaths, and all three carry exactly this one's peers — react, react-dom and
 * `@12-apps/ui` — so the split bought a consumer nothing and cost it a decision.
 */
export * from "./screens";
export * from "./settings";
export * from "./pages";
/**
 * The "Acesso à conta" surface — the states, the arrangements and the flow the
 * prototype settled. Same entry point as everything else here for the same
 * reason: it carries the identical peers, so a subpath would cost a consumer a
 * decision and buy it nothing.
 */
export * from "./access";
export { createWebEmailAuth } from "./create-web-email-auth";
export type { WebEmailAuth, WebEmailAuthConfig } from "./create-web-email-auth";

/** "Excluir minha conta" and the grace-period screen (FUT-5322). */
export * from "./account-deletion";
export * from "./account-deletion/surface";
