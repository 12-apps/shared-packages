/**
 * `createWebPostalCode(config)` — the web surface: checks the configuration
 * once, and returns the field with it bound.
 */

import type React from 'react';

import { resolvePostalCodeConfig, type PostalCodeConfig } from './config';
import { StaffPostalCodeField, type WebPostalCodeFieldProps } from './staff-field';

/** What `createWebPostalCode` returns. */
export interface WebPostalCode {
  /** The field, with the configuration bound; the staff props draw the required block under it. */
  readonly PostalCodeField: (props: WebPostalCodeFieldProps) => React.ReactElement;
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
  return { PostalCodeField };
}
