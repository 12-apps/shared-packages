import * as React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

import type { BoxImageProps } from './BoxImage.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { isDecorative, NATIVE_RESIZE_MODE } from '../../data-display/Image/Image.metrics';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';

/** What the picture tells a screen reader: its `alt`, nothing when `alt` is empty, and React Native's own silence with none. */
const naming = (alt: string | undefined): object => {
  if (alt === undefined) return {};
  return isDecorative(alt) ? { accessible: false, 'aria-hidden': true } : { alt, accessible: true, 'aria-label': alt, role: 'img' };
};

/**
 * The native `BoxImage`: a react-native `Image` laid out with `Box`'s
 * resolver. It stretches to its box, which is CSS's `object-fit: fill`.
 */
export const BoxImage = React.forwardRef<React.ComponentRef<typeof Image>, BoxImageProps>(
  ({ src, alt, loading: _loading, style: own, ...props }, ref) => {
    const { style, rest, common } = useFixedElement(props);
    return (
      <Image
        ref={ref}
        source={src === undefined ? undefined : { uri: src }}
        resizeMode={NATIVE_RESIZE_MODE.fill}
        {...common}
        {...naming(alt)}
        {...deviceProps(rest)}
        style={[style as StyleProp<ImageStyle>, own]}
      />
    );
  },
);

BoxImage.displayName = 'BoxImage';
(BoxImage as RowReadable).rowReadable = true;
(BoxImage as InlineLevel).inlineLevel = (props) => sharesLine(props, true);
