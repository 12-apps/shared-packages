import type * as React from 'react';
import type {
  GestureResponderEvent,
  NativeSyntheticEvent,
  PressableProps,
  PressableStateCallbackType,
  StyleProp,
  TargetedEvent,
  ViewStyle,
} from 'react-native';

import type { ButtonBaseProps, ButtonProgress, ButtonVariant } from './Button.base';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

export type { ButtonBaseProps, ButtonBelow, ButtonProgress, ButtonVariant, ButtonWeight, SoftGroundName } from './Button.base';

/** The three parts of a native button's paint a ground reads and rewrites: its colours only. */
export interface GroundablePaint {
  container: { borderColor?: unknown };
  pressed: { borderColor?: unknown };
  label: { color?: unknown };
}

/** What `softGround` (`@12-apps/ui/button-extras`) returns: pass it to `ground` as it is. */
export type ButtonGround = <P extends GroundablePaint>(
  theme: UiTheme,
  variant: ButtonVariant,
  neutral: boolean,
  palette: UiPaletteColor,
  paint: P,
) => {
  /** The paint held on the ground. */
  paint: P;
  /** Draws nothing: it warns, in development, of a ground nobody could measure. */
  notice: React.ReactElement;
  /** The ground itself, which the label of a button that is off is calculated on; none where nothing of the button stands on it bare. */
  on: string | undefined;
};

/** `oneLine` (`@12-apps/ui/button-extras`): pass it to `noWrap` as it is. A native label is one line already. */
export interface ButtonOneLine {
  readonly oneLine: true;
}

/**
 * The native `Button`. `onClick` keeps its web name — the 179 call sites in
 * the origin apps spell it that way and a shared screen should not have to
 * know which renderer it is on — and `onPress` is accepted too, because that is
 * what a React Native developer will reach for. Both fire.
 */
export type ButtonProps = ButtonBaseProps<ButtonGround, ButtonOneLine> &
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
    /** The busy spinner's accessible name; defaults to the button's own text, else (an icon alone) the English `loading`. */
    loadingLabel?: string;
    /**
     * Last over the button's own paint. A function of the press state, as
     * Pressable's own `style` is, for a caller whose fill changes when pressed
     * (a provider's brand colour on `SocialLoginButton`, FUT-7869).
     */
    style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  };
