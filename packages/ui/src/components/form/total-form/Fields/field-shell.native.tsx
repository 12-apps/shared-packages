import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import type { BoundFormField } from '../form-fields.native';
import { useLabelledBy } from '../../../../platform/field-focus.native';
import { FormControl, FormLabel, FormMessage } from '../../Form/Form.native';
import { describedByWith } from './described-by';
import type { Focusable } from '../../../utility/TopLayer/TopLayer.base';

/** The view a field is measured by. */
export function FieldShell({ shell, children }: { shell: BoundFormField<Focusable>['shell']; children: React.ReactNode }): React.JSX.Element {
  return (
    // Not collapsable: Android would drop a view that draws nothing, and there would be nothing to measure.
    <View ref={shell.ref} collapsable={false} onLayout={shell.look} onFocus={shell.look} style={styles.shell}>
      {children}
    </View>
  );
}

interface LabelledFieldProps {
  shell: BoundFormField<Focusable>['shell'];
  name: string;
  label: string | undefined;
  error: string | undefined;
  messageId: string | undefined;
  testId: string;
  children: React.ReactNode;
}

/** The label over a control and the error under it, as the web's fields lay them out. */
export function LabelledField({ shell, name, label, error, messageId, testId, children }: LabelledFieldProps): React.JSX.Element {
  return (
    <FormControl fullWidth>
      <FieldShell shell={shell}>
        {label ? (
          <FormLabel htmlFor={name} error={Boolean(error)}>
            {label}
          </FormLabel>
        ) : null}
        {children}
        {error ? (
          <FormMessage error id={messageId} dataTestId={`${testId}-message`}>
            {error}
          </FormMessage>
        ) : null}
      </FieldShell>
    </FormControl>
  );
}

interface FieldDescription {
  messageId: string | undefined;
  /** What a browser follows, and a device says instead. */
  description: { 'aria-describedby': string | undefined; accessibilityHint: string | undefined };
}

/**
 * The caller's own description first, then the error. The error is handed over
 * as text: the message registers its own a render later, and a field that has
 * just been focused is read by then.
 */
export function useFieldDescription(error: string | undefined, callerIds: string | undefined, callerHint?: string): FieldDescription {
  const messageId = `${React.useId()}-message`;
  const { hint } = useLabelledBy({ id: undefined, describedBy: callerIds, focus: undefined });
  const shown = error ? messageId : undefined;
  return {
    messageId: shown,
    description: {
      'aria-describedby': describedByWith(callerIds, shown),
      accessibilityHint: [callerHint, hint, error].filter(Boolean).join(' ') || undefined,
    },
  };
}

const styles = StyleSheet.create({
  shell: { width: '100%' },
});
