import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View, type DimensionValue, type ScrollView, type ViewStyle } from 'react-native';

import { bothLayouts, useKeyboardRoom, useScroller, useScrollPosition } from './ScrollArea.hooks.native';
import { SCROLL_AREA, sharePercent } from './ScrollArea.metrics';
import type { ScrollAreaProps, ScrollAreaSize } from './ScrollArea.types.native';
import { ScrollAreaViewport, type ScrollAreaViewportProps } from './ScrollAreaViewport.native';
import { ScrollToTopButton } from './ScrollToTopButton.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { moveKeyboardFocus } from '../../../platform/focus.native';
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

/**
 * What the area holds. The empty state reads from its middle, so it scrolls down only.
 * `view` names what is being shown: another direction, or content that came or
 * went, is another view, and a view starts at the top.
 */
function contentOf({ children, emptyContent, orientation = 'vertical' }: Pick<ScrollAreaProps, 'children' | 'emptyContent' | 'orientation'>) {
  const empty = !children && Boolean(emptyContent);
  const axis = empty ? ('vertical' as const) : orientation;
  return { empty, shown: empty ? emptyContent : children, axis, view: `${axis}-${children ? 'filled' : 'bare'}` };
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

/** How far sideways a browser's scroller is, which a `scrollTo` without an `x` sets back to 0; a device leaves it. */
const sidewaysPlace = (scroller: ScrollView | null): number | undefined =>
  Platform.OS === 'web' ? scroller?.getScrollableNode().scrollLeft : undefined;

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
      onPress={(byKeyboard) => {
        scroller.current?.scrollTo({ x: sidewaysPlace(scroller.current), y: 0, animated: smoothScroll && !reduced });
        // The button leaves with the focus on it, so the area takes it over: its own arrows go on from there.
        if (byKeyboard && Platform.OS === 'web') moveKeyboardFocus(scroller.current, { preventScroll: true });
      }}
    />
  );
}

interface ScrollingPartProps
  extends Omit<ScrollAreaViewportProps, 'position'>,
    Pick<ScrollAreaProps, 'scrollToTopButton' | 'scrollToTopLabel' | 'scrollToTopThreshold' | 'smoothScroll' | 'variant' | 'onScroll'> {
  view: string;
  scroller: React.RefObject<ScrollView | null>;
  /** How far the button sits from the area's end. */
  buttonBottom: number;
}

/** The scroller, and what is drawn over it: the busy mark and the way back to the top. */
function ScrollingPart({
  scrollToTopButton, scrollToTopLabel, scrollToTopThreshold, smoothScroll, variant, onScroll, view, scroller, buttonBottom, ...viewport
}: ScrollingPartProps): React.JSX.Element {
  const { disabled, loading, testId } = viewport;
  const position = useScrollPosition({ threshold: scrollToTopThreshold, disabled, onScroll, view, scroller });
  return (
    <>
      <ScrollAreaViewport {...viewport} position={position} />
      {loading && <LoadingIndicator />}
      <BackToTop
        scrollToTopButton={scrollToTopButton}
        scrollToTopLabel={scrollToTopLabel}
        smoothScroll={smoothScroll}
        variant={variant}
        idle={disabled || loading}
        visible={position.past}
        bottom={buttonBottom}
        testId={`${testId}-to-top`}
        scroller={scroller}
      />
    </>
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
  const keyboard = useKeyboardRoom({ fixed, sideways: orientation === 'horizontal' });
  const content = contentOf({ children, emptyContent, orientation });
  const id = resolveTestId(rest, testId) ?? testId;

  return (
    <View
      {...withoutTestIdProps(rest)}
      ref={keyboard.ref}
      onLayout={bothLayouts(keyboard.onLayout, onLayout)}
      testID={id}
      style={[box, style, keyboard.room > 0 && { paddingBottom: keyboard.room }]}
    >
      <ScrollingPart
        view={content.view}
        regionLabel={regionLabel}
        orientation={content.axis}
        disabled={disabled}
        loading={loading}
        alwaysShowScrollbar={alwaysShowScrollbar}
        padding={theme.spacing(contentPadding)}
        empty={content.empty}
        testId={id}
        setScroller={setScroller}
        noteHeight={keyboard.noteHeight}
        onResize={onResize}
        onScroll={onScroll}
        scrollToTopButton={scrollToTopButton}
        scrollToTopLabel={scrollToTopLabel}
        scrollToTopThreshold={scrollToTopThreshold}
        smoothScroll={smoothScroll}
        variant={variant}
        scroller={scroller}
        buttonBottom={SCROLL_AREA.buttonInset + keyboard.overlap}
      >
        {content.shown}
      </ScrollingPart>
    </View>
  );
}

(ScrollArea as InlineLevel).inlineLevel = false;
