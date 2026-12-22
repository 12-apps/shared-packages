import type { StackBaseProps } from '../Stack/Stack.base';

/** What `Stack` adds to `Box`. A form with a `gap` or a `direction` is a `Stack` already: a column unless told otherwise. */
export type BoxFormStackProps = Pick<StackBaseProps, 'divider'>;
