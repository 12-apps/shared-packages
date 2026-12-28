import * as React from 'react';

import type { SelectFieldProps } from './Fields.base';
import { LabelledField, useFieldDescription } from './field-shell.native';
import type { KeepsTouch } from '../../../../platform/control-press';
import type { InlineLevel } from '../../../../platform/inline-level';
import type { Focusable } from '../../../utility/TopLayer/TopLayer.base';
import { useFormBusy } from '../../FormHold/FormHold';
import { Select } from '../../Select/Select.native';
import { useFormContext } from '../FormContext';
import { useFormField } from '../form-fields.native';

/** The native `SelectField`: the web's, on the native `Select`. */
export function SelectField({ name, options, label, placeholder, 'aria-describedby': callerIds }: SelectFieldProps): React.JSX.Element {
  const { values, errors, setFieldValue } = useFormContext();
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();
  const error = errors[name];
  const testId = `total-form-field-${name}`;
  const { control, shell } = useFormField<Focusable>({ name, off: busy });
  const { messageId, description } = useFieldDescription(error, callerIds);

  return (
    <LabelledField shell={shell} name={name} label={label} error={error} messageId={messageId} testId={testId}>
      <Select
        options={options}
        placeholder={placeholder}
        value={values[name] ?? ''}
        error={Boolean(error)}
        // A `FormLabel` names only a text field: the question names the control here, as on the web.
        aria-label={label}
        {...description}
        disabled={busy}
        inputRef={control}
        dataTestId={testId}
        onChange={(event) => setFieldValue(name, String(event.target.value))}
      />
    </LabelledField>
  );
}

(SelectField as KeepsTouch).keepsItsTouch = true;
(SelectField as InlineLevel).inlineLevel = false;
