/**
 * `createWebPostalCode(config)` — the web surface: checks the configuration
 * once, and returns the field with it bound.
 */

import type React from 'react';

import { resolvePostalCodeConfig, type PostalCodeConfig } from './config';
import { PostalCodeFieldView } from './postal-code-field';
import type { PostalCodeFieldProps } from './types';

/** What `createWebPostalCode` returns. */
export interface WebPostalCode {
  /** The field, with the configuration bound. */
  readonly PostalCodeField: (props: PostalCodeFieldProps) => React.ReactElement;
}

/**
 * Builds the web surface.
 *
 * @throws Error when a required key is missing or the country is unknown.
 */
export function createWebPostalCode(config: PostalCodeConfig): WebPostalCode {
  const resolved = resolvePostalCodeConfig(config);
  function PostalCodeField(props: PostalCodeFieldProps): React.ReactElement {
    return <PostalCodeFieldView {...props} config={resolved} />;
  }
  return { PostalCodeField };
}
