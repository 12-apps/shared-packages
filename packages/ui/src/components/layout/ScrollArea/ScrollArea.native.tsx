import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View, type DimensionValue, type ScrollView, type ViewStyle } from 'react-native';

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

/** What the area holds. The empty state reads from its middle, so it scrolls down only. */
function contentOf({ children, emptyContent, orientation = 'vertical' }: Pick<ScrollAreaProps, 'children' | 'emptyContent' | 'orientation'>) {
  const empty = !children && Boolean(emptyContent);
  return empty ? { empty, shown: emptyContent, axis: 'vertical' as const } : { empty, shown: children, axis: orientation };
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

interface BackToTopProps extends Pick<ScrollAreaProps, 'scrollToTopButton' | 'scrollToTopLabel' | 'smoothScroll' | 'variant'> {
  /** The area takes no touch: locked, or busy. */
  idle: boolean;
  visible: boolean;
  bottom: number;
  testId: string;
  scroller: React.RefObject<ScrollView | null>;
}

/** The way back to the top, for an area that asked for it and can be touched. */
function BackToTop({
  scrollToTopButton, scrollToTopLabel, smoothScroll = true, variant, idle, scroller, ...rest
}: BackToTopProps): React.JSX.Element | null {
  const reduced = useReducedMotion();
  if (!scrollToTopButton || !scrollToTopLabel || idle) return null;
  return (
    <ScrollToTopButton
      {...rest}
      glass={variant === 'glass'}
      label={scrollToTopLabel}
      onPress={() => scroller.current?.scrollTo({ y: 0, animated: smoothScroll && !reduced })}
    />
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
    regionLabel, children, emptyContent, orientation, smoothScroll, variant,
    scrollToTopButton, scrollToTopLabel, scrollToTopThreshold,
    alwaysShowScrollbar = false, disabled = false, loading = false, testId = 'scroll-area',
    width, height, maxWidth, maxHeight, contentPadding = 0, scrollRef, onScroll, onResize, onLayout, style, ...rest
  } = props;
  const theme = useUiTheme();
  const { fixed, box } = areaBox({ width, height, maxWidth, maxHeight });
  const { scroller, setScroller } = useScroller(scrollRef);
  const position = useScrollPosition({ threshold: scrollToTopThreshold, disabled, onScroll });
  const keyboard = useKeyboardRoom({ fixed, sideways: orientation === 'horizontal' });
  const { empty, shown, axis } = contentOf({ children, emptyContent, orientation });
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
        orientation={axis}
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
        {shown}
      </ScrollAreaViewport>
      {loading && <LoadingIndicator />}
      <BackToTop
        scrollToTopButton={scrollToTopButton}
        scrollToTopLabel={scrollToTopLabel}
        smoothScroll={smoothScroll}
        variant={variant}
        idle={disabled || loading}
        visible={position.past}
        bottom={SCROLL_AREA.buttonInset + keyboard.overlap}
        testId={`${id}-to-top`}
        scroller={scroller}
      />
    </View>
  );
}
