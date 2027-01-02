import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { iconFill } from './icon-color';
import { iconGlyph } from './icon-glyph';
import { ICON_LINE, iconCircles, iconPress, iconStrokeWidth, iconViewBox } from './icon-line';
import { ICON_INLINE_DROP, ICON_TEXT_DROP, ICON_TEXT_SCALE, iconSize, type IconBaseProps, type IconByName, type IconGlyphBaseProps } from './Icon.types';
import { pxAsDp } from '../components/layout/Box/box-px';
import type { InlineLevel } from '../platform/inline-level';
import { resolveTestId } from '../platform/test-id';
import { useTextIconSize } from '../platform/text-size.native';
import { useUiTheme } from '../provider/use-ui-theme.native';

interface IconNativeProps {
  style?: StyleProp<ViewStyle>;
}

export interface IconProps extends IconBaseProps, IconNativeProps {}

export interface IconGlyphProps extends IconGlyphBaseProps, IconNativeProps {}

type NamedProps = IconByName<IconProps>;
type AnyIconProps = NamedProps | IconGlyphProps;

/** How far under the line of the text around it the glyph is drawn, in dp. */
function underTheLine(size: AnyIconProps['size'], inline: boolean, textIcon: number): number {
  if (size === 'text') return textIcon * ICON_TEXT_DROP;
  return inline ? (textIcon / ICON_TEXT_SCALE) * ICON_INLINE_DROP : 0;
}

/**
 * The native `Icon`: `react-native-svg` drawing the same generated path the web
 * `SvgIcon` draws, in the same 24-unit box, at the same px size.
 *
 * Two signatures, `name` LAST: `ComponentProps<typeof Icon>` and
 * `Parameters<typeof Icon>` read only the last one, and hosts take the type of
 * `name` from them to pass it back.
 */
export function Icon(props: AnyIconProps): React.JSX.Element;
export function Icon(props: NamedProps): React.JSX.Element;
export function Icon({ size, inline = false, color, ink, label, style, ...rest }: AnyIconProps): React.JSX.Element {
  const theme = useUiTheme();
  const glyph = iconGlyph(rest);
  const text = useTextIconSize();
  const px = size === 'text' ? text.px : iconSize(pxAsDp(size));
  const drop = text.inText ? underTheLine(size, inline, text.px) : 0;
  const onTheLine = drop ? { transform: [{ translateY: drop }] } : null;
  const own = [onTheLine, iconPress(glyph, label)].filter(Boolean);
  const fill = iconFill(theme, color, theme.palette.text.primary, ink);
  const { name, paths } = glyph;
  const strokeWidth = iconStrokeWidth(glyph, rest.strokeWidth);
  const line = strokeWidth === undefined ? { fill } : { ...ICON_LINE, stroke: fill, strokeWidth };
  const testId = resolveTestId(rest, `icon-${name}`);

  return (
    <Svg
      width={px}
      height={px}
      viewBox={iconViewBox(glyph)}
      fill={fill}
      style={own.length ? [...own, style] : style}
      testID={testId}
      role="img"
      aria-label={label}
      aria-hidden={!label}
    >
      {iconCircles(glyph).map((circle, index) => (
        <Circle key={index} {...circle} {...line} />
      ))}
      {paths.map((d) => (
        <Path key={d} d={d} {...line} />
      ))}
    </Svg>
  );
}

Icon.displayName = 'Icon';
(Icon as InlineLevel).inlineLevel = true;
