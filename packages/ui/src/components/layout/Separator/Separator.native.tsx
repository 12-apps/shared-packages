import * as React from 'react';
import { StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import {
  isRelativeLength,
  LABELLED_RULE_MIN_PX,
  separatorMargin,
  separatorThickness,
} from './Separator.metrics';
import type { SeparatorProps, SeparatorVariant } from './Separator.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';
import { toNativeDimension } from '../Spacer/Spacer.native';

/** Dash and gap, in thicknesses: the same on every platform. */
const DASHES: Partial<Record<SeparatorVariant, number>> = { dashed: 3, dotted: 1 };

/** A palette path (`primary.main`, `divider`) as `sx` reads it on the web; any other string is a colour. */
function ruleColor(theme: UiTheme, color: string | undefined): string {
  if (!color) return theme.palette.divider;
  const found = color
    .split('.')
    .reduce<unknown>(
      (node, key) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[key] : undefined),
      theme.palette,
    );
  return typeof found === 'string' ? found : color;
}

/** The rule's extent along its axis, as the web reads `length`. */
function ruleLength(length: SeparatorProps['length']): DimensionValue {
  if (!length) return '100%';
  if (typeof length === 'number') return length <= 1 ? `${length * 100}%` : length;
  return toNativeDimension(length) ?? '100%';
}

interface RuleProps {
  variant: SeparatorVariant;
  isHorizontal: boolean;
  thickness: number;
  color: string;
}

/**
 * The line itself, inside a box that has its size. A solid rule is that box's
 * fill. Dashes and dots are an SVG stroke: React Native draws a border on one
 * side only unreliably when it is dashed or dotted.
 */
function lineFill({ variant, isHorizontal, thickness, color }: RuleProps): { fill?: ViewStyle; drawn: React.ReactNode } {
  const inThicknesses = DASHES[variant];
  // Solid, and the web's `gradient` if a shared story or caller still sends it.
  if (!inThicknesses) return { fill: { backgroundColor: color }, drawn: null };
  const middle = thickness / 2;
  const dash = thickness * inThicknesses;
  return {
    drawn: (
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Line
          x1={isHorizontal ? 0 : middle}
          y1={isHorizontal ? middle : 0}
          x2={isHorizontal ? '100%' : middle}
          y2={isHorizontal ? middle : '100%'}
          stroke={color}
          strokeWidth={thickness}
          strokeDasharray={[dash, dash]}
        />
      </Svg>
    ),
  };
}

/** A labelled separator's rules: the row or column splits what the label leaves, or each is `length`. */
function labelledRule(isHorizontal: boolean, thickness: number, length: SeparatorProps['length']): ViewStyle {
  const across: ViewStyle = isHorizontal
    ? { height: thickness, minWidth: LABELLED_RULE_MIN_PX }
    : { width: thickness };
  if (!length) {
    return {
      ...across,
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      ...(isHorizontal ? null : { minHeight: LABELLED_RULE_MIN_PX }),
    };
  }
  const along = ruleLength(length);
  if (isHorizontal) return { ...across, width: along, flexShrink: 1000 };
  // A relative length caps the rule's share, never sizes it: Yoga counts a
  // percentage height against the window, and an unsized row grows to it.
  return isRelativeLength(length)
    ? { ...across, flexGrow: 1, flexShrink: 1, flexBasis: 0, maxHeight: along, minHeight: LABELLED_RULE_MIN_PX }
    : { ...across, height: along, flexShrink: 0 };
}

interface LabelledProps {
  theme: UiTheme;
  rule: RuleProps;
  length: SeparatorProps['length'];
  children: React.ReactNode;
  /** What the separator itself carries. */
  box: React.ComponentProps<typeof View> & { ref: React.Ref<View> };
  crossMargin: ViewStyle;
  style: SeparatorProps['style'];
}

/** A rule on each side of the label. */
function Labelled({ theme, rule, length, children, box, crossMargin, style }: LabelledProps): React.ReactElement {
  const [labelHeight, setLabelHeight] = React.useState(0);
  const { isHorizontal, thickness } = rule;
  const { fill, drawn } = lineFill(rule);
  const line = [fill, labelledRule(isHorizontal, thickness, length)];
  const relative = !length || isRelativeLength(length);
  const stretched = !isHorizontal && relative;
  // Beside neighbours a group of relative length gives way, as the web's does; a fixed one keeps its own.
  const givesWay = isHorizontal && relative;
  return (
    <View
      {...box}
      style={[
        styles.group,
        crossMargin,
        { flexDirection: isHorizontal ? 'row' : 'column', gap: theme.spacing(2) },
        stretched ? styles.stretch : null,
        // Only along a row: a column shares its shrink with the group too, so the label's height is its floor.
        givesWay ? [styles.givesWay, { minHeight: labelHeight }] : null,
        style,
      ]}
    >
      <View style={line}>{drawn}</View>
      <View
        style={{ flexShrink: 1, paddingHorizontal: theme.spacing(1) }}
        onLayout={(event) => setLabelHeight(event.nativeEvent.layout.height)}
      >
        <Text variant="body" size="sm" color="secondary" align="center">
          {children}
        </Text>
      </View>
      <View style={line}>{drawn}</View>
    </View>
  );
}

/**
 * The native `Separator`. `role="separator"` and `aria-orientation` are what
 * react-native-web draws; a device screen reader has no such role.
 */
export const Separator = React.forwardRef<View, SeparatorProps>((props, ref) => {
  const {
    variant = 'solid',
    orientation = 'horizontal',
    size = 'md',
    color,
    margin,
    length,
    children,
    style,
    ...others
  } = props;
  const theme = useUiTheme();
  const isHorizontal = orientation === 'horizontal';
  // A string React Native cannot read (`calc()`) takes the size's margin.
  const space = toNativeDimension(separatorMargin(size, margin)) ?? separatorMargin(size);
  const crossMargin = (isHorizontal ? { marginVertical: space } : { marginHorizontal: space }) as ViewStyle;
  const thickness = separatorThickness(size);
  const rule: RuleProps = { variant, isHorizontal, thickness, color: ruleColor(theme, color) };
  const { fill, drawn } = lineFill(rule);
  const shared = {
    ref,
    role: 'separator' as const,
    'aria-orientation': orientation,
    testID: resolveTestId(others),
    ...withoutTestIdProps(others),
  };

  if (children) {
    return (
      <Labelled theme={theme} rule={rule} length={length} box={shared} crossMargin={crossMargin} style={style}>
        {children}
      </Labelled>
    );
  }

  const along = ruleLength(length);
  // React Native does not shrink by default and the web does: the rule gives way, never below its own thickness.
  const box: ViewStyle = isHorizontal
    ? { width: along, height: thickness, minHeight: thickness }
    : { width: thickness, height: along, minWidth: thickness };
  return (
    <View {...shared} style={[fill, crossMargin, styles.givesWay, box, style]}>
      {drawn}
    </View>
  );
});

Separator.displayName = 'Separator';
(Separator as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  group: { alignItems: 'center' },
  stretch: { alignSelf: 'stretch' },
  givesWay: { flexShrink: 1 },
});
