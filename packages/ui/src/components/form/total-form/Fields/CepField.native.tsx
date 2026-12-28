import * as React from 'react';
import type { TextInput } from 'react-native';

import type { CepFieldProps } from './CepField.types.native';
import { FieldShell } from './field-shell.native';
import { useOwnedAutofill } from './owned-autofill';
import type { KeepsTouch } from '../../../../platform/control-press';
import type { InlineLevel } from '../../../../platform/inline-level';
import { CepField as BaseCepField } from '../../CepField/CepField.native';
import { useFormBusy } from '../../FormHold/FormHold';
import { useFormContext } from '../FormContext';
import { useFormField } from '../form-fields.native';

/** The native `CepField`: the web's, on the native `form/CepField`, which draws and says its own label, status and error. */
export function CepField({ name, label, lookup, fills, debounceMs, copy, size, labelPlacement, autoComplete }: CepFieldProps): React.JSX.Element {
  const { values, errors, setFieldValue } = useFormContext();
  const { handleResolved, clearOwned } = useOwnedAutofill(fills);
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();
  const { control, shell, keys } = useFormField<TextInput>({ name, off: busy, typed: true });
  const handleChange = React.useCallback((masked: string) => setFieldValue(name, masked), [name, setFieldValue]);

  return (
    <FieldShell shell={shell}>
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
        inputRef={control}
        {...keys}
        dataTestId={`total-form-field-${name}`}
      />
    </FieldShell>
  );
}

(CepField as KeepsTouch).keepsItsTouch = true;
(CepField as InlineLevel).inlineLevel = false;
