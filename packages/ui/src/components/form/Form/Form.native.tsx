import * as React from 'react';
import { StyleSheet, Text as RNText, View, type TextStyle } from 'react-native';

import { errorTextInk } from './Form.ink.native';
import { FORM_LABEL_FONT_SIZE, FORM_LINE_HEIGHT, FORM_MESSAGE_FONT_SIZE, FORM_SPACING, FORM_TEXT_GAP } from './Form.metrics';
import type { FormControlProps, FormFieldProps, FormLabelProps, FormMessageProps, FormProps } from './Form.types.native';
import { FieldFocusProvider, useFieldLabel, useFieldMessage } from '../../../platform/field-focus.native';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * Whether a field sits in an inline form. There a field takes a whole line, the
 * block it is on the web, while a bare control shares its line with the next.
 */
const InlineFormContext = React.createContext(false);

/**
 * The native `Form`: the web form's column of fields, its width cap and its
 * spacing. Layout only; see `Form.types.native.ts` for the submit it has not.
 */
export const Form = React.forwardRef<View, FormProps>(
  ({ variant = 'vertical', maxWidth = 'full', spacing = 'md', children, style, ...others }, ref) => {
    const theme = useUiTheme();
    return (
      <View
        ref={ref}
        role="form"
        {...withoutTestIdProps(others)}
        testID={resolveTestId(others)}
        style={[styles.fullWidth, style]}
      >
        <View
          style={[
            styles.fullWidth,
            maxWidth === 'full' ? null : { maxWidth: theme.breakpoints[maxWidth] },
            variant === 'inline' ? styles.inline : { gap: theme.spacing(FORM_SPACING[spacing]) },
          ]}
        >
          <InlineFormContext.Provider value={variant === 'inline'}>{children}</InlineFormContext.Provider>
        </View>
      </View>
    );
  },
);

Form.displayName = 'Form';

/** A label over its control, and the error or the helper text under it. */
export function FormField({
  name,
  label,
  required,
  error,
  helperText,
  children,
  dataTestId,
}: FormFieldProps): React.JSX.Element {
  const inline = React.useContext(InlineFormContext);
  const idFor = (part: string): string | undefined =>
    dataTestId ? childTestId({ dataTestId }, part, dataTestId) : undefined;
  const message = error || helperText;
  return (
    <FieldFocusProvider>
      <View testID={dataTestId} style={inline ? styles.fullWidth : null}>
        {label ? (
          <FormLabel required={required} error={Boolean(error)} htmlFor={name} dataTestId={idFor('label')}>
            {label}
          </FormLabel>
        ) : null}
        <FormControl dataTestId={idFor('control')}>
          {children}
          {message ? (
            <FormMessage error={Boolean(error)} dataTestId={idFor('message')}>
              {message}
            </FormMessage>
          ) : null}
        </FormControl>
      </View>
    </FieldFocusProvider>
  );
}

/** Pressing it focuses the field whose `id` is `htmlFor`, which it also names. */
export function FormLabel({ required, error, children, htmlFor, dataTestId }: FormLabelProps): React.JSX.Element {
  const theme = useUiTheme();
  const focusField = useFieldLabel(htmlFor, textContent(children));
  const style: TextStyle = {
    color: error ? errorTextInk(theme) : theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: FORM_LABEL_FONT_SIZE,
    lineHeight: FORM_LABEL_FONT_SIZE * FORM_LINE_HEIGHT,
    fontWeight: '500',
    marginBottom: theme.spacing(FORM_TEXT_GAP),
  };
  return (
    <RNText testID={dataTestId} style={style} onPress={focusField} suppressHighlighting>
      {children}
      {required ? <RNText style={{ color: errorTextInk(theme) }}>{' *'}</RNText> : null}
    </RNText>
  );
}

/** The box a control and its message share. `error` draws nothing here, as on the web. */
export function FormControl({ fullWidth = true, children, dataTestId }: FormControlProps): React.JSX.Element {
  return (
    <FieldFocusProvider>
      <View testID={dataTestId} style={fullWidth ? styles.fullWidth : null}>
        {children}
      </View>
    </FieldFocusProvider>
  );
}

/** A field whose `aria-describedby` holds this `id` reads it as its hint. */
export function FormMessage({ error, children, dataTestId, id }: FormMessageProps): React.JSX.Element {
  const theme = useUiTheme();
  useFieldMessage(id, textContent(children));
  const style: TextStyle = {
    color: error ? errorTextInk(theme) : theme.palette.text.secondary,
    fontFamily: theme.typography.fontFamily,
    fontSize: FORM_MESSAGE_FONT_SIZE,
    lineHeight: FORM_MESSAGE_FONT_SIZE * FORM_LINE_HEIGHT,
    marginTop: theme.spacing(FORM_TEXT_GAP),
  };
  return (
    <RNText id={id} testID={dataTestId} style={style}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
