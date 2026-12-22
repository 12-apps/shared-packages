import * as React from 'react';
import type { GestureResponderEvent } from 'react-native';

export type SubmitHandler = (event: GestureResponderEvent) => void;

/** The `onSubmit` of the `BoxForm` around a `BoxButton`; a device has no form to run it. */
export const FormSubmitContext = React.createContext<SubmitHandler | undefined>(undefined);
