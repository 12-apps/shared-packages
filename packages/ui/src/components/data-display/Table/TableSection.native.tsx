import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Platform, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { plainText } from '../../../platform/text-children';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_INK } from './Table.ink';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import type { TableDensity } from './Table.types.native';
import { callerContent } from './TableParts.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** How far a sideways-scrolled table has moved, and the width it shows; both 0 while it fits. */
export interface SidewaysScroll {
  x: Animated.Value;
  shown: number;
}

/** The sideways scroller's offset, followed only by a table with `sections`, whose headings stay in sight. */
export const useSideways = (
  sectioned: boolean,
  { scrolls, total, available }: { scrolls: boolean; total: number; available: number },
) => {
  const [x] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const furthest = Math.max(total - available, 0);
  const follow = useCallback(
    (to: number) => {
      // A bounce past either end moves the rows, never the heading off its own.
      offset.current = Math.min(Math.max(to, 0), furthest);
      x.setValue(offset.current);
    },
    [x, furthest],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => follow(event.nativeEvent.contentOffset.x),
    [follow],
  );
  // A rotation or a resize may pull the scroller back to its new end and send no scroll.
  useLayoutEffect(() => follow(offset.current), [follow]);
  return {
    sideways: { x, shown: scrolls ? available : 0 },
    follow: sectioned ? { onScroll, scrollEventThrottle: 16 } : undefined,
  };
};

/**
 * The heading over a section's rows, the width of the table. A browser hears
 * a header cell, as the web's `<th scope="colgroup">`; a device, which has no
 * table roles, a heading it can jump to. Words are read as one element; a node
 * is not, which would put what it holds, a button say, out of reach. What it
 * shows moves with the scroller, so it stays in sight and wraps to the width
 * on screen while the rows scroll sideways.
 */
export const SectionHeading: React.FC<{
  theme: UiTheme;
  density: TableDensity;
  title: React.ReactNode;
  scroll: SidewaysScroll;
  testID: string;
}> = ({ theme, density, title, scroll, testID }) => {
  const { cellPadding, fontSize } = TABLE_DENSITY_METRICS[density];
  const text = plainText(title);
  const device = Platform.OS !== 'web';
  const padding = dp(theme, cellPadding[1]);
  return (
    <Box testID={testID} role="row" bg={TABLE_INK.sectionBg} bordered="bottom" borderColor={TABLE_INK.rule}>
      <View
        role={device ? 'heading' : 'columnheader'}
        accessible={(device && text !== null) || undefined}
        style={{ paddingVertical: dp(theme, cellPadding[0]), paddingHorizontal: padding }}
      >
        <Animated.View
          style={scroll.shown > 0 && { width: scroll.shown - 2 * padding, transform: [{ translateX: scroll.x }] }}
        >
          {text === null ? (
            callerContent(title, theme, density)
          ) : (
            <Text weight="semibold" color={TABLE_INK.sectionText} size={fontSize}>
              {text}
            </Text>
          )}
        </Animated.View>
      </View>
    </Box>
  );
};
