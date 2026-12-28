'use client';

import React, { useCallback } from 'react';

import { CepField as BaseCepField } from '../../CepField';
import { useFormBusy } from '../../FormHold/FormHold';
import { useFormContext } from '../FormContext';
import type { CepFieldBoundProps } from './Fields.base';
import { useOwnedAutofill } from './owned-autofill';

export type { CepFills } from './Fields.base';

/** Props for the `total-form` {@link CepField}. */
export interface CepFieldProps extends CepFieldBoundProps {
  /**
   * The `<input>`'s `autocomplete`. Defaults to `postal-code`; pass `off` when
   * the form holds somebody else's address (FUT-4140).
   */
  autoComplete?: string;
}

/**
 * CEP field bound to {@link useFormContext}: masks and validates the CEP, then
 * writes the resolved logradouro/bairro/cidade/UF straight into the sibling
 * fields named by `fills`.
 *
 * It will not overwrite work the user has done. A target field is only written
 * when it is empty, or when it still holds the exact value THIS component put
 * there — so correcting the CEP re-fills the address, but a hand-edited street
 * survives the next lookup.
 *
 * @example
 * ```tsx
 * <Fields.CepField
 *   name="postalCode"
 *   lookup={lookupCep}
 *   fills={{ street: 'addressLine1', neighborhood: 'neighborhood', city: 'city', state: 'state' }}
 * />
 * ```
 */
export function CepField({
  name,
  label,
  lookup,
  fills,
  debounceMs,
  copy,
  size,
  labelPlacement,
  autoComplete,
}: CepFieldProps): React.ReactElement {
  const { values, errors, setFieldValue } = useFormContext();
  const { handleResolved, clearOwned } = useOwnedAutofill(fills);
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();

  const handleChange = useCallback(
    (masked: string) => setFieldValue(name, masked),
    [name, setFieldValue],
  );

  return (
    <BaseCepField
      copy={copy}
      name={name}
      label={label}
      value={values[name] ?? ''}
      error={errors[name]}
      onChange={handleChange}
      onLookup={lookup}
      onResolved={handleResolved}
      onNotFound={clearOwned}
      debounceMs={debounceMs}
      size={size}
      labelPlacement={labelPlacement}
      autoComplete={autoComplete}
      disabled={busy}
      dataTestId={`total-form-field-${name}`}
    />
  );
}
