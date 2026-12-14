import type { GestureResponderEvent, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { RadioGroupBaseProps } from './RadioGroup.base';

export type { RadioGroupBaseProps, RadioGroupVariant, RadioOption } from './RadioGroup.base';

/**
 * The change a native `RadioGroup` reports: the `{ target: { value } }` shape
 * MUI's `ChangeEvent` gives, and the value second, as MUI passes it.
 */
export interface RadioGroupChangeEvent {
  target: { value: string };
  nativeEvent?: GestureResponderEvent['nativeEvent'];
}

/** The native `RadioGroup`: the shared contract, plus a `View`'s own props. */
export type RadioGroupProps = RadioGroupBaseProps &
  Omit<ViewProps, keyof RadioGroupBaseProps | 'style'> & {
    value?: string | null;
    onChange?: (event: RadioGroupChangeEvent, value: string) => void;
    'aria-label'?: string;
    style?: StyleProp<ViewStyle>;
    'data-testid'?: string;
  };
