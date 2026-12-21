import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import type { ButtonProps } from './Button.types.native';

const SIDE_MARGINS = ['margin', 'marginHorizontal', 'marginLeft', 'marginRight', 'marginStart', 'marginEnd'] as const;

/**
 * `fullWidth`: stretched across a column; across a row, `width: '100%'` gives
 * way (`flexShrink`) to siblings that do not shrink. A side margin the caller
 * sets would be added to that 100% and overflow a column, so it keeps the
 * stretch alone, which takes margins off the width.
 */
export function fullWidthStyle(style: ButtonProps['style']): StyleProp<ViewStyle> {
  const own = StyleSheet.flatten(style);
  const margined = SIDE_MARGINS.some((key) => own?.[key] !== undefined);
  return margined ? styles.fullWidth : [styles.fullWidth, styles.fullRow];
}

const styles = StyleSheet.create({
  fullWidth: { alignSelf: 'stretch' },
  fullRow: { width: '100%', flexShrink: 1 },
});
