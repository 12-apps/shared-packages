/**
 * `createWebPostalCode(config)` — the web surface: checks the configuration
 * once, and returns the field and the doubt with it bound.
 */

import type React from 'react';

import { resolvePostalCodeConfig, type PostalCodeConfig } from './config';
import { PostalCodeCheckView, type PostalCodeCheckProps } from './postal-code-check';
import { StaffPostalCodeField, type WebPostalCodeFieldProps } from './staff-field';
import { usePostalCodeDoubt, type PostalCodeDoubt } from './use-postal-code-doubt';
import type { PostalCodeAddress } from './types';

/** What `createWebPostalCode` returns. */
export interface WebPostalCode {
  /** The field, with the configuration bound; the staff props draw the required block under it. */
  readonly PostalCodeField: (props: WebPostalCodeFieldProps) => React.ReactElement;
  /**
   * The CEP doubt's check (staff): mount it in the host's flow, so it outlives
   * the step the warning is shown on. Needs `checkWords`, `searchByStreet`,
   * `report` and `staffWords` in the configuration.
   */
  readonly usePostalCodeDoubt: (input: { readonly address: PostalCodeAddress; readonly armed: boolean }) => PostalCodeDoubt;
  /** The doubt's warning, drawn under the address from the check's state. */
  readonly PostalCodeCheck: (props: PostalCodeCheckProps) => React.ReactElement | null;
}

/**
 * Builds the web surface.
 *
 * @throws Error when a required key is missing or the country is unknown.
 */
export function createWebPostalCode(config: PostalCodeConfig): WebPostalCode {
  const resolved = resolvePostalCodeConfig(config);
  function PostalCodeField(props: WebPostalCodeFieldProps): React.ReactElement {
    return <StaffPostalCodeField {...props} config={resolved} />;
  }
  return {
    PostalCodeField,
    usePostalCodeDoubt: (input) => usePostalCodeDoubt(resolved, input),
    PostalCodeCheck: (props) => <PostalCodeCheckView {...props} config={resolved} />,
  };
}
