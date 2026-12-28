import * as React from 'react';
import { type DimensionValue, StyleSheet, View } from 'react-native';

import { isFractionCap, resolveRatio } from './AspectRatio.base';
import type { AspectRatioProps } from './AspectRatio.types.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

const PERCENT = /^\d+(?:\.\d+)?%$/;
const PX = /^(\d+(?:\.\d+)?)px$/;

/** A cap as React Native takes it: a fraction as a percent, design px, `%` or `px` strings. */
function cap(value: number | string | undefined): DimensionValue | undefined {
  if (typeof value === 'number') return isFractionCap(value) ? `${value * 100}%` : value;
  if (value === undefined) return undefined;
  if (PERCENT.test(value)) return value as `${number}%`;
  const px = PX.exec(value);
  return px ? Number(px[1]) : undefined;
}

/**
 * The native `AspectRatio`. As on the web, the outer box spans its parent under
 * the caps and the ratio box inside it takes its height from that width, so a
 * `maxHeight` caps the outer box and never narrows the content, which then
 * overflows it visibly.
 */
export function AspectRatio({
  children,
  variant = '16:9',
  ratio,
  maxWidth,
  maxHeight,
  style,
  ...rest
}: AspectRatioProps): React.JSX.Element {
  return (
    <View
      {...withoutTestIdProps(rest)}
      testID={resolveTestId(rest)}
      style={[styles.outer, { maxWidth: cap(maxWidth), maxHeight: cap(maxHeight) }, style]}
    >
      <View style={[styles.ratio, { aspectRatio: resolveRatio(variant, ratio) }]}>
        <View style={styles.content}>{children}</View>
      </View>
    </View>
  );
}

(AspectRatio as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  outer: { width: '100%' },
  ratio: { width: '100%' },
  content: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
