/**
 * The address guard of a server-side fetch whose URL came from a caller (SSRF):
 * which addresses it may never reach, and the socket lookup that enforces it.
 * Import it from `@12-apps/shared-helpers/requests/public-address`; the subpath
 * has no import side effect, unlike the `requests` barrel.
 */
export { isNonPublicAddress } from './address';
export { createPublicOnlyLookup } from './lookup';
