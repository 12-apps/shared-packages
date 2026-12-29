import * as React from 'react';
import type { View } from 'react-native';

import { FormSubmitContext, submitOf, useSendScope } from './BoxForm.submit.native';
import type { BoxFormProps } from './BoxForm.types.native';
import { FormScopeProvider, useFormScope } from '../../../platform/form-scope.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { Box } from '../Box/Box.native';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps } from '../fixed-element.native';
import { withDividers } from '../Stack/with-dividers';

/**
 * The native `BoxForm`: a `Box`, whose `onSubmit` a submitting `BoxButton`
 * inside runs. `onSend` is also run by a `Button type="submit"` and by the
 * return key of an `Input`. Never `accessible`: that would make the form one element for a
 * screen reader and hide the controls in it.
 */
export const BoxForm = React.forwardRef<View, BoxFormProps>(({ divider, children, onSubmit, onSend, noValidate: _noValidate, ...props }, ref) => {
  const around = useFormScope();
  const scope = useSendScope(onSend);
  return (
    <FormSubmitContext.Provider value={submitOf(onSubmit, onSend)}>
      <FormScopeProvider value={scope ?? around}>
        <Box ref={ref} {...deviceProps(props)}>
          {withDividers(children, divider)}
        </Box>
      </FormScopeProvider>
    </FormSubmitContext.Provider>
  );
});

BoxForm.displayName = 'BoxForm';
(BoxForm as RowReadable).rowReadable = true;
(BoxForm as InlineLevel).inlineLevel = (props) => sharesLine(props, false);
