import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CarouselBaseProps } from './Carousel.base';
import { PHOTO_SCRIM } from './Carousel.paint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { WHITE } from '../../../tokens/shadow';

const styles = StyleSheet.create({
  counter: { position: 'absolute', zIndex: 2 },
  counterText: { fontWeight: '600', color: WHITE },
});

/** The "n of m" chip over the photo; the slides are the live region, not this. */
export function CarouselCounter({ text, position = 'top-end' }: {
  text: string;
  position?: CarouselBaseProps['counterPosition'];
}): React.JSX.Element {
  const theme = useUiTheme();
  const edge = theme.spacing(1.5);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.counter,
        {
          end: edge,
          [position === 'top-end' ? 'top' : 'bottom']: edge,
          paddingHorizontal: theme.spacing(1),
          paddingVertical: theme.spacing(0.25),
          borderRadius: theme.spacing(2),
          backgroundColor: PHOTO_SCRIM,
        },
      ]}
    >
      <Text testID="carousel-counter" style={[muiTypeStyle(theme, 'caption'), styles.counterText]}>
        {text}
      </Text>
    </View>
  );
}
