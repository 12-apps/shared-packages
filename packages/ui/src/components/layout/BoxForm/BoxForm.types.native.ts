import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { BoxFormSendProps, BoxFormStackProps } from './BoxForm.base';
import type { SubmitHandler } from './BoxForm.submit.native';
import type { BoxBaseProps } from '../Box/Box.base';
import type { WithCorner } from '../Box/Box.types.native';

/** The native `BoxForm`: the neutral `Box` and `Stack` props and a `View`'s own. */
export interface BoxFormProps extends WithCorner<BoxBaseProps>, BoxFormStackProps, BoxFormSendProps, Omit<ViewProps, keyof BoxBaseProps | 'style'> {
  /**
   * Alone, runs when a submitting `BoxButton` inside is pressed, with that
   * press. With `onSend`, runs first whatever sends the form, a `Button` and
   * Enter too, and `event.preventDefault()` stops `onSend`; Enter's event has
   * no touch in it.
   */
  onSubmit?: SubmitHandler;
  /** The browser's own validation, which a device does not have: accepted for a shared screen, and changes nothing. */
  noValidate?: boolean;
  style?: StyleProp<ViewStyle>;
}
