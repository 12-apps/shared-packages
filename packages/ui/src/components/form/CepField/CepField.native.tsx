import * as React from 'react';
import { View } from 'react-native';

import { cepDigits, formatCep, isValidCep } from '@12-apps/forms-core';

import type { CepAddress, CepFieldProps, CepLookupStatus } from './CepField.types.native';
import { useCepLookup } from './CepField.lookup';
import { FormControl, FormLabel, FormMessage } from '../Form/Form.native';
import { Input, Spinner, fieldValueRead } from '../Input/Input.native';
import type { CepFieldCopy } from '../../../copy';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria, webRole } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { roleMark } from '../../../tokens/role-paint';

const PLACEHOLDER = '00000-000';

/** The caller's two callbacks, silent once the field is gone: a form left mid-lookup is not filled. */
function useWhileMounted({ onResolved, onNotFound }: Pick<CepFieldProps, 'onResolved' | 'onNotFound'>): {
  onResolved: (address: CepAddress) => void;
  onNotFound: () => void;
} {
  const mounted = React.useRef(true);
  // Not a layout effect: a Suspense boundary that hides the field cleans those, and the field is still in the form.
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return {
    onResolved: (address) => {
      if (mounted.current) onResolved?.(address);
    },
    onNotFound: () => {
      if (mounted.current) onNotFound?.();
    },
  };
}

/** The status in words; none while idle, or while the caller's error is shown. */
const statusWords = (status: CepLookupStatus, copy: CepFieldCopy, error: string | undefined): string =>
  status === 'idle' || error ? '' : copy[status];

/** What a screen reader adds to the field: its error or status, then the caller's own hint. */
const fieldHint = (error: string | undefined, words: string, own: string | undefined): string | undefined =>
  [error || words, own].filter(Boolean).join(' ') || undefined;

/**
 * Where the label is drawn: over the box, or handed to the `Input` for its own
 * place. A label with no words is neither: it would draw an empty line and take
 * the name a `FormField` around the field gives it.
 */
const placedLabel = ({ label = 'CEP', labelPlacement = 'above' }: Pick<CepFieldProps, 'label' | 'labelPlacement'>): { above?: string; inside?: string } => {
  if (!label || (typeof label === 'string' && label.trim() === '')) return {};
  return labelPlacement === 'inside' ? { inside: label } : { above: label };
};

/** What describes the field in a browser: its error, or else the lookup's outcome. */
const describedBy = (error: CepFieldProps['error'], testId: string): string => `${testId}-${error ? 'message' : 'status'}`;

/** The lookup's outcome as a live region: always drawn, so that Android and a browser hear it fill. */
function CepStatus({ status, words, testId }: { status: CepLookupStatus; words: string; testId: string }): React.JSX.Element {
  useAnnouncement(words, 'polite');
  return (
    <View id={`${testId}-status`} {...webRole('status')} aria-live="polite">
      {words === '' ? null : (
        <FormMessage error={status === 'notfound'} dataTestId={`${testId}-${status}`}>
          {words}
        </FormMessage>
      )}
    </View>
  );
}

/**
 * The native `CepField`: the web's mask, lookup and status line on the native
 * `Input`.
 *
 * The field stays editable while it looks up. The native `Input` turns itself
 * off while `loading`, which would close the keyboard under the person's
 * fingers, so the spinner is drawn here and `loading` is not passed.
 */
export function CepField({
  value,
  onChange,
  onLookup,
  onResolved,
  onNotFound,
  label,
  placeholder = PLACEHOLDER,
  error,
  disabled = false,
  debounceMs = 500,
  name = 'postalCode',
  dataTestId,
  copy,
  size,
  labelPlacement,
  autoComplete = 'postal-code',
  accessibilityHint,
  inputRef,
  enterKeyHint,
  onSubmitEditing,
}: CepFieldProps): React.JSX.Element {
  const theme = useUiTheme();
  const testId = dataTestId ?? `cep-field-${name}`;
  const status = useCepLookup({
    digits: cepDigits(value),
    complete: isValidCep(value),
    disabled,
    debounceMs,
    onLookup,
    ...useWhileMounted({ onResolved, onNotFound }),
    asksAgainOnReturn: true,
  });
  const { above, inside } = placedLabel({ label, labelPlacement });
  const loading = status === 'loading';
  const words = statusWords(status, copy, error);

  return (
    <FormControl fullWidth>
      {above ? (
        <FormLabel htmlFor={name} error={Boolean(error)}>
          {above}
        </FormLabel>
      ) : null}
      <Input
        id={name}
        testID={testId}
        inputRef={inputRef}
        inputMode="numeric"
        enterKeyHint={enterKeyHint}
        onSubmitEditing={onSubmitEditing}
        autoComplete={autoComplete}
        size={size}
        label={inside}
        placeholder={placeholder}
        value={value}
        error={Boolean(error)}
        disabled={disabled}
        onChangeText={(text) => onChange(formatCep(text))}
        aria-busy={loading}
        // A device has no `aria-describedby`: it reads the same words as the field's hint.
        accessibilityHint={fieldHint(error, words, accessibilityHint)}
        {...webAria({ 'aria-describedby': describedBy(error, testId) })}
        endAdornment={
          loading ? <Spinner color={roleMark(theme, theme.palette.primary)} testID={`${testId}-spinner`} label={copy.loading} /> : undefined
        }
      />
      {error ? (
        <FormMessage error id={`${testId}-message`} dataTestId={`${testId}-message`}>
          {error}
        </FormMessage>
      ) : null}
      <CepStatus status={status} words={words} testId={testId} />
    </FormControl>
  );
}

(CepField as NoPressRuled<CepFieldProps>).readsWhenOffAs = ({ value, placeholder = PLACEHOLDER }) => fieldValueRead({ value, placeholder });
// Off, its box keeps the touch and nothing in it still works: its one adornment is a spinner.
(CepField as NoPressRuled<CepFieldProps>).coveredWhenOffWith = () => true;
(CepField as KeepsTouch).keepsItsTouch = true;
(CepField as InlineLevel).inlineLevel = false;
CepField.displayName = 'CepField';
