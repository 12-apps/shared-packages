'use client';

import React from 'react';

import { CategorySelect } from '../../CategorySelect';
import { useFormBusy } from '../../FormHold/FormHold';
import { useFormContext } from '../FormContext';
import type { CategoryFieldProps } from './Fields.base';

export type { CategoryFieldProps } from './Fields.base';

/**
 * Category picker bound to {@link useFormContext}.
 *
 * The sibling {@link SelectField} flattens a category tree into one list, which
 * is the thing the hierarchical picker exists to stop. Use this wherever the
 * field's options nest.
 *
 * Form values are strings, so "nothing chosen" travels as `""` — mapped to and
 * from the control's `null` here rather than making every caller do it.
 */
export function CategoryField({
  name,
  options,
  label,
  placeholder,
  allowParentSelection = true,
  copy,
}: CategoryFieldProps): React.ReactElement {
  const { values, errors, setFieldValue } = useFormContext();
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();
  const error = errors[name];

  return (
    <CategorySelect
      copy={copy}
      mode="single"
      fullWidth
      label={label}
      placeholder={placeholder}
      options={options}
      allowParentSelection={allowParentSelection}
      value={values[name] ? values[name] : null}
      error={error}
      onChange={(next) => setFieldValue(name, next ?? '')}
      disabled={busy}
      dataTestId={`total-form-field-${name}`}
    />
  );
}
