/**
 * `@12-apps/postal-code/react` — the web half: `createWebPostalCode`, the fill
 * rule it applies, and their types. A storefront imports
 * `@12-apps/postal-code/react/storefront` instead.
 */

export { createWebPostalCode, type WebPostalCode } from './create-web-postal-code';
export { resolvePostalCodeConfig, type PostalCodeConfig, type PostalCodeWords } from './config';
export {
  FILLED_FIELDS,
  postalCodeFill,
  postalCodeUndo,
  type FillableAddress,
  type PostalCodeFilled,
  type PostalCodeWrite,
} from './fill';
export { postalCodeTestIds } from './postal-code-field';
export type {
  PostalCodeAddress,
  PostalCodeAddressPatch,
  PostalCodeEditSource,
  PostalCodeFieldProps,
  PostalCodeStatus,
} from './types';
