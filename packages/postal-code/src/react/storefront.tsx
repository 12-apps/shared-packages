/**
 * `@12-apps/postal-code/react/storefront` — the one component a storefront
 * needs: the field with its fill rule and status line, configured by props.
 * It loads the field's own modules and nothing else: no surface factory, no
 * wiring, no provider (a test walks this entry's import graph).
 */

import type React from 'react';
import { useMemo } from 'react';

import { resolvePostalCodeConfig, type PostalCodeConfig } from './config';
import { PostalCodeFieldView } from './postal-code-field';
import type { PostalCodeFieldProps } from './types';

/** The storefront field's props: the configuration and the field's own. */
export type StorefrontPostalCodeFieldProps = PostalCodeConfig & PostalCodeFieldProps;

/**
 * The postal-code field for a storefront.
 *
 * @throws Error when a required configuration prop is missing or the country is unknown.
 */
export function PostalCodeField(props: StorefrontPostalCodeFieldProps): React.ReactElement {
  const { country, lookup, words, testIdPrefix, focusNumber, ...field } = props;
  const config = useMemo(
    () => resolvePostalCodeConfig({ country, lookup, words, testIdPrefix, focusNumber }),
    [country, lookup, words, testIdPrefix, focusNumber],
  );
  return <PostalCodeFieldView {...field} config={config} />;
}

export type { PostalCodeConfig, PostalCodeWords } from './config';
export type {
  PostalCodeAddress,
  PostalCodeAddressPatch,
  PostalCodeEditSource,
  PostalCodeFieldProps,
  PostalCodeStatus,
} from './types';
