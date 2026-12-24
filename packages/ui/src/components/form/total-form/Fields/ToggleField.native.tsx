import * as React from 'react';

import type { ToggleFieldProps } from './Fields.base';
import { LabelledField, useFieldDescription } from './field-shell.native';
import type { PressOperated } from '../../../../platform/control-press';
import type { InlineLevel } from '../../../../platform/inline-level';
import type { Focusable } from '../../../utility/TopLayer/TopLayer.base';
import { useFormBusy } from '../../FormHold/FormHold';
import { ToggleGroup } from '../../ToggleGroup/ToggleGroup.native';
import { useFormContext } from '../FormContext';
import { useFormField } from '../form-fields.native';

/** The native `ToggleField`: the web's, on the native `ToggleGroup`. A press on the chosen segment keeps it. */
export function ToggleField({ name, options, label, 'aria-describedby': callerIds }: ToggleFieldProps): React.JSX.Element {
  const { values, errors, setFieldValue } = useFormContext();
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const busy = useFormBusy();
  const error = errors[name];
  const testId = `total-form-field-${name}`;
  const { control, shell } = useFormField<Focusable>({ name, off: busy || options.every(({ disabled }) => disabled) });
  const { messageId, description } = useFieldDescription(error, callerIds);

  return (
    <LabelledField shell={shell} name={name} label={label} error={error} messageId={messageId} testId={testId}>
      <ToggleGroup
        variant="exclusive"
        options={options}
        value={values[name] ?? ''}
        fullWidth
        // A `FormLabel` names only a text field: the question names the group here, as on the web.
        aria-label={label}
        aria-invalid={error ? true : undefined}
        {...description}
        disabled={busy}
        inputRef={control}
        dataTestId={testId}
        onChange={(_event, next) => {
          if (typeof next === 'string') setFieldValue(name, next);
        }}
      />
    </LabelledField>
  );
}

(ToggleField as PressOperated).changesByPress = true;
(ToggleField as InlineLevel).inlineLevel = false;
