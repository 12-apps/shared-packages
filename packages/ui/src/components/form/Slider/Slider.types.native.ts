import type {
  BlurEvent,
  FocusEvent,
  GestureResponderEvent,
  GestureResponderHandlers,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native';

import type { SliderBaseProps, SliderValue } from './Slider.base';

export type {
  SliderBaseProps,
  SliderMark,
  SliderOwnProps,
  SliderValue,
  SliderVariant,
} from './Slider.base';

/**
 * The change a native `Slider` reports.
 *
 * Shaped as `{ target: { value, name } }` because that is what MUI puts on the
 * event it hands `onChange`; the value also arrives as the second argument and
 * the moved thumb as the third, exactly as MUI passes them.
 */
export interface SliderChangeEvent {
  target: { value: SliderValue; name?: string };
}

/** What the slider answers itself, so a caller cannot replace it by accident. */
type OwnedViewProps =
  | keyof GestureResponderHandlers
  | 'accessibilityActions'
  | 'accessibilityRole'
  | 'accessibilityValue'
  | 'children'
  | 'onAccessibilityAction'
  | 'onBlur'
  | 'onFocus'
  | 'role'
  | 'style';

/** The native `Slider`: the shared contract, plus a `View`'s own props. */
export type SliderProps = SliderBaseProps &
  Omit<ViewProps, keyof SliderBaseProps | OwnedViewProps> & {
    onChange?: (event: SliderChangeEvent, value: SliderValue, activeThumb: number) => void;
    /** The finger lifted, or a key or an accessibility action moved the thumb. */
    onChangeCommitted?: (event: SliderChangeEvent, value: SliderValue) => void;
    /** Both spellings fire, on a tap. */
    onClick?: (event: GestureResponderEvent) => void;
    onPress?: (event: GestureResponderEvent) => void;
    onFocus?: (event: FocusEvent) => void;
    onBlur?: (event: BlurEvent) => void;
    /** On the slider's own area; `vertical` takes its height from here. */
    style?: StyleProp<ViewStyle>;
  };
