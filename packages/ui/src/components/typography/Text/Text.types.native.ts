import type { StyleProp, TextProps as RNTextProps, TextStyle } from 'react-native';

import type { TextBaseProps } from './Text.base';

export type { TextAlign, TextBaseProps, TextBelow, TextFamily, TextInk, TextOwnSize, TextSize, TextVariant, TextWeight } from './Text.base';

/** The native `Text`: the shared contract, plus a react-native `Text`'s own props. */
export type TextProps = TextBaseProps &
  Omit<RNTextProps, keyof TextBaseProps | 'style'> & {
    /**
     * The tag the web draws, so a screen shared with it passes one here too.
     * Accepted and never forwarded: a device has no tags. It only says, as on the
     * web, whether the text is a block or runs inline.
     */
    as?: string;
    style?: StyleProp<TextStyle>;
  };
