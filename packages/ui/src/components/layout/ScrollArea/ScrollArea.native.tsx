import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';

import { bothLayouts, useKeyboardRoom, useScroller, useScrollPosition } from './ScrollArea.hooks.native';
import { SCROLL_AREA, sharePercent } from './ScrollArea.metrics';
import type { ScrollAreaProps, ScrollAreaSize } from './ScrollArea.types.native';
import { ScrollAreaViewport } from './ScrollAreaViewport.native';
import { ScrollToTopButton } from './ScrollToTopButton.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const dimension = (size: ScrollAreaSize | undefined): DimensionValue | undefined =>
  typeof size === 'number' ? (sharePercent(size) ?? size) : size;

/** The area's box. Beside other things in a column it gives up room, unless its height is a length. */
function areaBox({ width = '100%', height = '100%', maxWidth, maxHeight }: Pick<ScrollAreaProps, 'width' | 'height' | 'maxWidth' | 'maxHeight'>) {
  const fixed = typeof dimension(height) === 'number';
  const box: ViewStyle = {
    width: dimension(width),
    height: dimension(height),
    maxWidth: dimension(maxWidth),
    maxHeight: dimension(maxHeight),
    flexShrink: fixed ? 0 : 1,
  };
  return { fixed, box };
}

function LoadingIndicator(): React.JSX.Element {
  const { palette } = useUiTheme();
  // The region says it is busy, so the spinner has nothing to add.
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none', alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator size={Platform.OS === 'ios' ? 'large' : 40} color={palette.primary.main} />
    </View>
  );
}

/**
 * The native `ScrollArea`: a named box whose content scrolls, down, sideways or
 * both ways.
 *
 * - The system draws the scrollbar.
 * - A field the soft keyboard would cover is brought above it.
 * - An area inside another scroller scrolls first, then hands the rest on.
 */
export function ScrollArea(props: ScrollAreaProps): React.JSX.Element {
  const {
    regionLabel, children, emptyContent, orientation = 'vertical', smoothScroll = true, variant = 'default',
    scrollToTopButton = false, scrollToTopLabel, scrollToTopThreshold = SCROLL_AREA.threshold,
    alwaysShowScrollbar = false, disabled = false, loading = false, testId = 'scroll-area',
    width, height, maxWidth, maxHeight, contentPadding = 0, scrollRef, onScroll, onResize, onLayout, style, ...rest
  } = props;
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  const { fixed, box } = areaBox({ width, height, maxWidth, maxHeight });
  const { scroller, setScroller } = useScroller(scrollRef);
  const position = useScrollPosition({ threshold: scrollToTopThreshold, disabled, onScroll });
  const keyboard = useKeyboardRoom({ fixed, sideways: orientation === 'horizontal' });
  const empty = !children && Boolean(emptyContent);
  const id = resolveTestId(rest, testId) ?? testId;

  return (
    <View
      {...withoutTestIdProps(rest)}
      ref={keyboard.ref}
      onLayout={bothLayouts(keyboard.onLayout, onLayout)}
      testID={id}
      style={[box, style, keyboard.room > 0 && { paddingBottom: keyboard.room }]}
    >
      <ScrollAreaViewport
        regionLabel={regionLabel}
        orientation={empty ? 'vertical' : orientation}
        disabled={disabled}
        loading={loading}
        alwaysShowScrollbar={alwaysShowScrollbar}
        padding={theme.spacing(contentPadding)}
        empty={empty}
        testId={id}
        setScroller={setScroller}
        position={position}
        noteHeight={keyboard.noteHeight}
        onResize={onResize}
      >
        {empty ? emptyContent : children}
      </ScrollAreaViewport>
      {loading && <LoadingIndicator />}
      {scrollToTopButton && scrollToTopLabel && !disabled && !loading && (
        <ScrollToTopButton
          visible={position.past}
          glass={variant === 'glass'}
          label={scrollToTopLabel}
          bottom={SCROLL_AREA.buttonInset + keyboard.overlap}
          testId={`${id}-to-top`}
          onPress={() => scroller.current?.scrollTo({ y: 0, animated: smoothScroll && !reduced })}
        />
      )}
    </View>
  );
}
