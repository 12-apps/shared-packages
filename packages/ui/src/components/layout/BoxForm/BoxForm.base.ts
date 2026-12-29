import type { StackBaseProps } from '../Stack/Stack.base';

/** What `Stack` adds to `Box`. A form with a `gap` or a `direction` is a `Stack` already: a column unless told otherwise. */
export type BoxFormStackProps = Pick<StackBaseProps, 'divider'>;

export interface BoxFormSendProps {
  /**
   * Runs when the form is sent, by any submit button in it (`Button` or
   * `BoxButton`) or by Enter in an `Input`, the same on both renderers. The
   * page never leaves for it. As in a browser, Enter sends nothing while every
   * submit button is off. It runs after `onSubmit`, which may stop it with
   * `event.preventDefault()`. Turn the submit button off while it sends: a double
   * tap runs it twice.
   */
  onSend?: () => void;
}
