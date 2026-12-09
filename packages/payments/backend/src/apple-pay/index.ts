/**
 * `@12-apps/payments-backend/apple-pay` — Apple Pay merchant validation
 * (FUT-3686), server-only.
 *
 * A subpath rather than the root entry because validation goes over
 * `node:https` (a client certificate cannot ride global `fetch`), and the root
 * entry must stay reachable from a browser bundle — see `../index.ts`.
 *
 * The vocabulary (`ApplePayIdentityPort`, the session and refusal-code types)
 * is ALSO on the root, type-only, so a host passing the port to
 * `buyerCheckoutConfig` and the frontend package naming the wire shapes need
 * not reach in here.
 */
export {
  createApplePayMerchantValidation,
  type ApplePayMerchantValidationOptions,
  type ApplePayMerchantValidationRoute,
} from './route';
export {
  ApplePayValidationError,
  applePayDomain,
  validateApplePayMerchant,
  type ApplePayValidationDeps,
  type ApplePayValidationInput,
} from './validate';
export { applePayEnrolmentFor, type ApplePayEnrolment } from './enrolment';
export {
  applePayPartnerMerchantId,
  platformApplePayIdentities,
  platformApplePayIdentity,
  platformApplePayIntegrator,
} from './platform-identity';
export { servesDomain } from './serves-domain';
export {
  syncApplePayDomains,
  type ApplePayDomainError,
  type ApplePayDomainRecord,
  type ApplePayDomainStatus,
  type ApplePayDomainStore,
  type ApplePayDomainSyncInput,
  type ApplePayDomainSyncResult,
} from './domain-sync';
export {
  APPLE_PAY_REGISTRATION_HOSTS,
  ApplePayRegistrationError,
  createApplePayRegistrationClient,
  type ApplePayPlatformIntegrator,
  type ApplePayRegisterInput,
  type ApplePayRegistrationClient,
  type ApplePayRegistrationDeps,
  type ApplePayRegistrationEnvironment,
  type ApplePayRegistrationFailureCode,
  type ApplePayUnregisterInput,
} from './registration';
export {
  APPLE_ROOT_CA_G3,
  ApplePayTokenError,
  applePayPublicKeyHash,
  createApplePayTokenDecryptor,
  type ApplePayDecryptedToken,
  type ApplePayPaymentData,
  type ApplePayProcessingIdentity,
  type ApplePayTokenDecryptor,
  type ApplePayTokenDecryptorOptions,
  type ApplePayTokenFailureCode,
} from './payment-token';
export { platformApplePayTokenDecryptor } from './platform-token';
export { APPLE_PAY_GATEWAY_HOSTS, applePayValidationUrl } from './gateway-hosts';
export type {
  ApplePayDomainRegistry,
  ApplePayIdentityContext,
  ApplePayIdentityPort,
  ApplePayMerchantIdentity,
  ApplePayMerchantSession,
  ApplePayValidationFailureCode,
  ApplePayValidationRefusalCode,
  ApplePayValidationResult,
} from './types';
