import type {
  GestureResponderEvent,
  NativeSyntheticEvent,
  PressableProps,
  PressableStateCallbackType,
  StyleProp,
  TargetedEvent,
  ViewStyle,
} from 'react-native';

import type { ButtonBaseProps, ButtonProgress } from './Button.base';

export type { ButtonBaseProps, ButtonBelow, ButtonGround, ButtonProgress, ButtonVariant, ButtonWeight } from './Button.base';

/**
 * The native `Button`. `onClick` keeps its web name — the 179 call sites in
 * the origin apps spell it that way and a shared screen should not have to
 * know which renderer it is on — and `onPress` is accepted too, because that is
 * what a React Native developer will reach for. Both fire.
 */
export type ButtonProps = ButtonBaseProps &
  Omit<PressableProps, keyof ButtonBaseProps | 'style' | 'onPress' | 'onFocus' | 'onBlur'> & {
    onClick?: (event: GestureResponderEvent) => void;
    onPress?: (event: GestureResponderEvent) => void;
    onFocus?: (event: NativeSyntheticEvent<TargetedEvent>) => void;
    onBlur?: (event: NativeSyntheticEvent<TargetedEvent>) => void;
    /**
     * Turns the button into the bar of something it waits for, as on the web:
     * it fills behind `progress.label`, says it is busy and disabled, and a
     * press does nothing. It wins over `loading`, and both over `disabled`.
     */
    progress?: ButtonProgress;
    /**
     * `submit` is held while its form is busy (`useFormBusy`); any other button
     * stays pressable. Inside a `total-form` `FormContainer` a press sends the
     * form, after `onClick` and `onPress`; `event.preventDefault()` in either
     * stops it. Outside one a press only runs the handlers.
     */
    type?: 'button' | 'submit' | 'reset';
    /** The busy spinner's accessible name; defaults to the labels pack's `loading`. */
    loadingLabel?: string;
    /**
     * Last over the button's own paint. A function of the press state, as
     * Pressable's own `style` is, for a caller whose fill changes when pressed
     * (a provider's brand colour on `SocialLoginButton`, FUT-7869).
     */
    style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  };
