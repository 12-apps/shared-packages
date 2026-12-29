import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type ViewStyle } from 'react-native';

import { plainText } from '../../../platform/text-children';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { isRightToLeft, keepBeside, type BrowserScroller } from './Table.beside';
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

/** The table's widths, as its layout gives them. */
interface SidewaysLayout {
  scrolls: boolean;
  total: number;
  available: number;
  /** The checkbox column's width, which scrolls away before the first column is held. */
  leading: number;
  widths: number[];
}

/** What a browser leaves clear at the scroller's edge when it brings a focused control into view. */
const clearOf = (held: number): ViewStyle | undefined =>
  Platform.OS === 'web' && held > 0 ? ({ scrollPaddingInlineStart: held } as ViewStyle) : undefined;

/**
 * The sideways scroller's offset, `followed` only by a table with `sections`
 * or a `fixed` column, which move with it. `reach` brings a column under the
 * fixed one out beside it.
 */
export const useSideways = (
  followed: boolean,
  { scrolls, total, available, leading, widths }: SidewaysLayout,
  fixed: boolean,
) => {
  const scroller = useRef<ScrollView>(null);
  const [x] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const drawnTotal = useRef(total);
  const furthest = total - available;
  const follow = useCallback(
    (to: number) => {
      // A bounce past either end moves the rows, never the heading off its own.
      offset.current = Math.max(0, Math.min(to, furthest));
      x.setValue(offset.current);
    },
    [x, furthest],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => follow(event.nativeEvent.contentOffset.x),
    [follow],
  );
  // A rotation or a resize may pull the scroller back and send no scroll: first to the end of
  // what was drawn, in the new width, and then to the end of what is drawn for that width.
  useLayoutEffect(() => {
    follow(Math.min(offset.current, drawnTotal.current - available));
    drawnTotal.current = total;
  }, [follow, total, available]);
  const past = useMemo(
    () => x.interpolate({ inputRange: [leading, leading + 1], outputRange: [0, 1], extrapolateLeft: 'clamp' }),
    [x, leading],
  );
  const reach = (at: number): void => {
    const beside = leading + widths.slice(1, at).reduce((sum, width) => sum + width, 0);
    if (offset.current > beside) scroller.current?.scrollTo({ x: beside, animated: false });
  };
  const held = fixed && scrolls ? (widths[0] ?? 0) : 0;
  const style = clearOf(held);
  // In a browser the scroller is the element itself. Right to left the column is not held.
  useLayoutEffect(() => {
    const element = scroller.current as unknown as BrowserScroller | null;
    if (Platform.OS !== 'web' || held === 0 || !element || isRightToLeft(element)) return undefined;
    return keepBeside(element, rtl => (rtl ? 0 : held));
  }, [held]);
  const scrolling = { ref: scroller, onScroll, scrollEventThrottle: 16, style };
  return { sideways: { x, shown: scrolls ? available : 0 }, past, reach, follow: followed ? scrolling : undefined };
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
