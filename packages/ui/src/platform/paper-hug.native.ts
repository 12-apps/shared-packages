import * as React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Whether the paper around a body is as tall as what it holds. In such a paper no
 * body grows: React Native can hand a growing child the whole of its parent's
 * `maxHeight`, which a browser never does. In a paper with a height of its own the
 * body grows, which is what puts the actions at the foot.
 *
 * Every paper gives its own answer, so an overlay rendered inside another never
 * reads the outer one's. `false` with no paper around.
 */
export const PaperHugsContext = React.createContext(false);

/**
 * `flexGrow: 0` and never just no `flexGrow`: React Native's own `ScrollView` grows.
 */
export const HUGGED_BODY: ViewStyle = { flexGrow: 0 };

/** Whether `style` gives a paper a height of its own. A `maxHeight` is a limit, not a height. */
export function hasOwnHeight(style: StyleProp<ViewStyle>): boolean {
  const { height, minHeight, flex, flexGrow }: ViewStyle = StyleSheet.flatten(style) ?? {};
  if (height !== undefined && height !== null && height !== 'auto') return true;
  return Boolean(minHeight && minHeight !== 'auto') || Number(flex) > 0 || Number(flexGrow) > 0;
}
