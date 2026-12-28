import * as React from 'react';

import type { CategoryFieldProps } from './Fields.base';
import { FieldShell } from './field-shell.native';
import type { KeepsTouch } from '../../../../platform/control-press';
import type { InlineLevel } from '../../../../platform/inline-level';
import type { Focusable } from '../../../utility/TopLayer/TopLayer.base';
import { CategorySelect } from '../../CategorySelect/CategorySelect.native';
import { useFormBusy } from '../../FormHold/FormHold';
import { useFormContext } from '../FormContext';
import { useFormField } from '../form-fields.native';

/** The native `CategoryField`: the web's, on the native `CategorySelect`, which draws and says its own label and error. */
export function CategoryField({ name, options, label, placeholder, allowParentSelection = true, copy }: CategoryFieldProps): React.JSX.Element {
  const { values, errors, setFieldValue } = useFormContext();
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();
  const { control, shell } = useFormField<Focusable>({ name, off: busy });

  return (
    <FieldShell shell={shell}>
      <CategorySelect
        copy={copy}
        mode="single"
        fullWidth
        label={label}
        placeholder={placeholder}
        options={options}
        allowParentSelection={allowParentSelection}
        // Form values are strings: "nothing chosen" travels as `''`, the control's `null`.
        value={values[name] ? values[name] : null}
        error={errors[name]}
        onChange={(next) => setFieldValue(name, next ?? '')}
        disabled={busy}
        inputRef={control}
        dataTestId={`total-form-field-${name}`}
      />
    </FieldShell>
  );
}

(CategoryField as KeepsTouch).keepsItsTouch = true;
(CategoryField as InlineLevel).inlineLevel = false;
