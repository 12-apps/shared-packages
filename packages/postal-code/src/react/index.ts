/**
 * `@12-apps/postal-code/react` — the web half: `createWebPostalCode`, the fill
 * rule it applies, and their types. A storefront imports
 * `@12-apps/postal-code/react/storefront` instead.
 */

export { createWebPostalCode, type WebPostalCode } from './create-web-postal-code';
export {
  resolvePostalCodeConfig,
  type DoubtCheckMode,
  type PostalCodeCheckWords,
  type PostalCodeConfig,
  type PostalCodeReport,
  type PostalCodeReportContext,
  type PostalCodeSearchStepWords,
  type PostalCodeStaffWords,
  type PostalCodeStaffWordsInput,
  type PostalCodeStreetQuery,
  type PostalCodeWords,
  type StreetSearchMode,
} from './config';
export {
  FILLED_FIELDS,
  postalCodeFill,
  postalCodeUndo,
  type FillableAddress,
  type PostalCodeFilled,
  type PostalCodeWrite,
} from './fill';
export { postalCodeTestIds } from './postal-code-field';
export {
  noPostalCodeTicked,
  postalCodeRequiredMet,
  postalCodeRequiredProblem,
  tickNoPostalCode,
  withoutDoubtedPostalCode,
  type NoPostalCodeChoice,
  type PostalCodeProblem,
  type PostalCodeRequiredWords,
  type PostalCodeRule,
} from './required';
export { searchStepTestIds } from './search-step';
export { requiredBlockTestIds, type PostalCodeMarks } from './required-block';
export { postalCodeCheckTestIds, type PostalCodeCheckProps } from './postal-code-check';
export type { PostalCodeDoubt, PostalCodeNamed } from './use-postal-code-doubt';
export type { PostalCodeStaffFieldProps, WebPostalCodeFieldProps } from './staff-field';
export { candidateLine, candidatePatch, type StreetSearchFound } from './street-candidates';
export { addressQuestion, SETTLE_MS, type StreetSearchState } from './use-street-search';
export type {
  PostalCodeAddress,
  PostalCodeAddressPatch,
  PostalCodeEditSource,
  PostalCodeFieldProps,
  PostalCodeStatus,
} from './types';
