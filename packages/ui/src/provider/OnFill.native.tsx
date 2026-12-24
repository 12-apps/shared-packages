import * as React from 'react';
import { Platform, StyleSheet, Text as RNText, View } from 'react-native';
import Svg from 'react-native-svg';

import { useHeldTheme } from './PageTheme.native';
import { UiThemeContext } from './ui-theme-context';
import { useUiTheme } from './use-ui-theme.native';
import { handedDown, pageAround } from '../tokens/page-around';
import type { UiTheme } from '../tokens/theme';

const inkedSvg = (node: React.ReactNode, ink: string | undefined): React.ReactNode => {
  if (ink === undefined) return node;
  if (Array.isArray(node)) return node.map((child: React.ReactNode) => inkedSvg(child, ink));
  if (!React.isValidElement<{ color?: unknown }>(node) || node.type !== Svg || node.props.color !== undefined) return node;
  return React.cloneElement(node, { color: ink });
};

/** `theme` writing in `ink`, still known as what a surface hands down where one is around it. */
const inkedTheme = (theme: UiTheme, ink: string): UiTheme => {
  const palette = { ...theme.palette, text: { ...theme.palette.text, primary: ink } };
  const page = pageAround(theme);
  return { ...theme, fillInk: ink, palette: page ? handedDown(palette, page.palette) : palette };
};

const Inherited = ({ ink, children }: { ink: string | undefined; children: React.ReactNode }): React.ReactNode =>
  Platform.OS === 'web' ? <View style={[styles.through, ink ? ({ color: ink } as object) : null]}>{children}</View> : children;

/**
 * WHAT A HOST PUTS ON A FILL WRITES IN THE FILL'S INK (FUT-8028).
 *
 * On the web a node inside a solid chip inherits `color`. React Native has no
 * inheritance, so a host's `<Text>` or `<Icon>` in the slot wrote the page's
 * ink on the brand (black on indigo). Here the page's ink, for the subtree, is
 * the fill's own; a node that states its colour keeps it. A bare string (a
 * chip's "AB" avatar) reads no theme, so it is given a text of that ink.
 *
 * An svg that paints in `currentColor` reads no theme either, and drew black.
 * An `Svg` is handed the ink as its `color`, which is what a device reads. In a
 * browser the ink is also the inherited `color`, so an svg inside a host's own
 * component takes it too; on a device that component states its colour.
 *
 * With no `ink` (a disabled button) the subtree keeps the theme around it, in
 * the same tree, so what stands in the slot stays mounted.
 */
export function OnFill({ ink, children }: { ink: string | undefined; children: React.ReactNode }): React.JSX.Element {
  const own = useUiTheme();
  const held = useHeldTheme();
  // The ink replaces the palette, which is what tells a filled surface's theme: its other inks are calculated before that.
  const theme = ink === undefined ? own : held;
  const value = React.useMemo(() => (ink === undefined ? theme : inkedTheme(theme, ink)), [theme, ink]);
  const isBare = typeof children === 'string' || typeof children === 'number';
  return (
    <UiThemeContext.Provider value={value}>
      {isBare ? <RNText style={ink ? { color: ink } : null}>{children}</RNText> : <Inherited ink={ink}>{inkedSvg(children, ink)}</Inherited>}
    </UiThemeContext.Provider>
  );
}

const styles = StyleSheet.create({ through: { display: 'contents' } });
