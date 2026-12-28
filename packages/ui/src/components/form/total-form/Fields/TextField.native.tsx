import * as React from 'react';
import type { TextInput, TextInputProps } from 'react-native';

import type { TextFieldInputProps, TextFieldProps } from './TextField.types.native';
import { LabelledField, useFieldDescription } from './field-shell.native';
import type { KeepsTouch } from '../../../../platform/control-press';
import type { InlineLevel } from '../../../../platform/inline-level';
import { useFormBusy } from '../../FormHold/FormHold';
import { Input } from '../../Input/Input.native';
import { useFormContext } from '../FormContext';
import { useFormField, type BoundFormField } from '../form-fields.native';

/** What the type refuses is dropped here too: plain JS or a cast would unbind the value, the label or every test that finds the field. */
const FIELD_OWNED = [
  'id', 'name', 'type', 'value', 'defaultValue', 'onChange', 'onChangeText', 'placeholder', 'size', 'color',
  'testID', 'data-testid', 'dataTestId', 'inputRef', 'inputStyle',
];

type CallerProps = Omit<TextFieldInputProps, 'style' | 'disabled' | 'editable' | 'readOnly' | 'ref'>;

/** The caller's props in three: those handed on as they are, the text's own style, and whether they turn the field off. */
function callerProps(inputProps: TextFieldInputProps = {}): { kept: CallerProps; inputStyle: TextInputProps['style']; ref: TextFieldInputProps['ref']; off: boolean } {
  const allowed = Object.fromEntries(Object.entries(inputProps).filter(([key]) => !FIELD_OWNED.includes(key))) as TextFieldInputProps;
  const { style, disabled, editable, readOnly, ref, ...kept } = allowed;
  return { kept, inputStyle: style, ref, off: disabled === true || editable === false || readOnly === true };
}

/** The form's own key, under what the caller asks of it. A field of many lines keeps Enter for a new line. */
function returnKey(keys: BoundFormField<TextInput>['keys'], { multiline, enterKeyHint, returnKeyType, onSubmitEditing }: CallerProps): Pick<TextInputProps, 'enterKeyHint' | 'onSubmitEditing'> {
  if (multiline || keys.onSubmitEditing === undefined) return {};
  return {
    ...(enterKeyHint === undefined && returnKeyType === undefined ? { enterKeyHint: keys.enterKeyHint } : {}),
    onSubmitEditing: (event) => {
      onSubmitEditing?.(event);
      keys.onSubmitEditing?.();
    },
  };
}

/**
 * The native `TextField`: the web's, on the native `Input`. The keyboard's own
 * key says "next" and goes to the field after it, and on the last field it says
 * "done" and sends the form.
 */
export function TextField({ name, label, type = 'text', placeholder, autoComplete, inputProps }: TextFieldProps): React.JSX.Element {
  const { values, errors, setFieldValue } = useFormContext();
  const { kept, inputStyle, ref, off: turnedOff } = callerProps(inputProps);
  // Held while the form waits on an upload (`useFormHold`), like the submit.
  const off = useFormBusy() || turnedOff;
  const error = errors[name];
  const testId = `total-form-field-${name}`;
  const { control, shell, keys } = useFormField<TextInput>({ name, off, typed: true });
  const { messageId, description } = useFieldDescription(error, kept['aria-describedby'], kept.accessibilityHint);

  return (
    <LabelledField shell={shell} name={name} label={label} error={error} messageId={messageId} testId={testId}>
      <Input
        autoComplete={autoComplete}
        {...kept}
        {...returnKey(keys, kept)}
        {...description}
        ref={ref}
        inputRef={control}
        inputStyle={inputStyle}
        id={name}
        type={type}
        placeholder={placeholder}
        value={values[name] ?? ''}
        error={Boolean(error)}
        disabled={off}
        dataTestId={testId}
        onChangeText={(text) => setFieldValue(name, text)}
      />
    </LabelledField>
  );
}

(TextField as KeepsTouch).keepsItsTouch = true;
(TextField as InlineLevel).inlineLevel = false;
