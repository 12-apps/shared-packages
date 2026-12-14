import type { StyleProp, TextProps as RNTextProps, TextStyle } from 'react-native';

import type { LinkBaseProps } from './Link.base';

export type { LinkBaseProps, LinkNavigateOptions, LinkPort, LinkUnderline, OpenLinkOptions } from './Link.base';

/** The native `Link`: the shared contract, plus a react-native `Text`'s own props. */
export type LinkProps = LinkBaseProps &
  Omit<RNTextProps, keyof LinkBaseProps | 'style' | 'onPress'> & {
    style?: StyleProp<TextStyle>;
    /** Runs before the link opens. */
    onPress?: RNTextProps['onPress'];
  };
