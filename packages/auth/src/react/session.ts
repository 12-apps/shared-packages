/**
 * `@12-apps/auth/react/session`: the session and the e-mail calls, with no
 * screen behind them. Runs in a browser and on React Native.
 */
export { createSessionAuth } from "./session-auth";
export type {
  Session,
  SessionAuth,
  SessionAuthConfig,
  SessionContextValue,
  SessionStatus,
  SessionUser,
} from "./session-auth";
export { sameOriginCallbackUrl } from "./sign-in-handoff";
export type { OpenSignIn, PageLocation, SignInOutcome, SignInRequest } from "./sign-in-handoff";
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
export { useAuthAction } from "./use-auth-action";
export type { AuthAction, AuthActionState } from "./use-auth-action";
export { CREDENTIALS_PROVIDER_ID } from "../credentials-provider-id";
export type { EmailAuthFailure, EmailAuthSettings } from "../email-credentials/types";
