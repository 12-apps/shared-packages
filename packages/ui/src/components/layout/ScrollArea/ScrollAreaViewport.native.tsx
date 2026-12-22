import * as React from 'react';
import {
  Platform,
  ScrollView,
  View,
  type FocusEvent,
  type LayoutChangeEvent,
  type ScrollViewProps,
  type ViewStyle,
} from 'react-native';

import type { ScrollOrientation } from './ScrollArea.base';
import { SCROLL_AREA } from './ScrollArea.metrics';
import type { useScrollPosition } from './ScrollArea.hooks.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

export interface ScrollAreaViewportProps {
  regionLabel: string;
  orientation: ScrollOrientation;
  disabled: boolean;
  loading: boolean;
  alwaysShowScrollbar: boolean;
  /** Room around the content, in dp. */
  padding: number;
  /** The empty state stands in for the content: centred, in the quieter ink. */
  empty: boolean;
  testId: string;
  setScroller: (node: ScrollView | null) => void;
  position: ReturnType<typeof useScrollPosition>;
  noteHeight: (part: 'viewport' | 'content', height: number) => void;
  onResize?: (dimensions: { width: number; height: number }) => void;
  children: React.ReactNode;
}

/**
 * The region's name and state. React Native's `ScrollView` hands its props to
 * the platform as they are: it does not translate `aria-*` the way `View` does.
 */
const regionA11y = (label: string, busy: boolean, disabled: boolean) => ({
  role: 'region' as const,
  tabIndex: disabled ? (-1 as const) : (0 as const),
  ...(Platform.OS === 'web'
    ? { 'aria-label': label, 'aria-busy': busy }
    : { accessibilityLabel: label, accessibilityState: { busy } }),
});

/** The ring of the area itself: a focused field inside it draws its own. */
function useOwnFocusRing(): { ring: ViewStyle | null; handlers: Pick<ScrollViewProps, 'onFocus' | 'onBlur'> } {
  const { palette } = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return {
    ring: focused
      ? {
          outlineStyle: 'solid',
          outlineWidth: SCROLL_AREA.focusRing.width,
          outlineOffset: SCROLL_AREA.focusRing.offset,
          outlineColor: palette.primary.main,
        }
      : null,
    handlers: {
      onFocus: (event: FocusEvent) => {
        if (event.target === event.currentTarget) handlers.onFocus(event);
      },
      onBlur: handlers.onBlur,
    },
  };
}

/** The content of a sideways scroller: at least as wide as the area, bare text no wider. */
function WideContent({ width, onLayout, children }: {
  width: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  children: (textWidth: number | undefined) => React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={{ minWidth: width }} onLayout={onLayout}>
      {children(width > 0 ? width : undefined)}
    </View>
  );
}

interface TwoWayScrollerProps extends Pick<ScrollAreaViewportProps, 'setScroller' | 'position' | 'noteHeight' | 'padding' | 'testId'> {
  /** What the outer scroller carries: the region's name, state, ring and size. */
  region: ScrollViewProps;
  /** What both scrollers do alike. */
  behaviour: ScrollViewProps;
  /** The content, which says how tall it is. */
  children: (onLayout: (event: LayoutChangeEvent) => void) => React.ReactNode;
}

/** A sideways scroller inside a vertical one: React Native's scrolls one way only. */
function TwoWayScroller({
  region, behaviour, setScroller, position, noteHeight, padding, testId, children,
}: TwoWayScrollerProps): React.JSX.Element {
  return (
    <ScrollView
      {...region}
      ref={setScroller}
      automaticallyAdjustKeyboardInsets
      onScroll={position.onAxisScroll('y')}
      onContentSizeChange={(_width, height) => {
        position.content.current = { ...position.content.current, height };
      }}
      // The sideways scroller fills a taller area, so a swipe under short content moves it too.
      contentContainerStyle={{ flexGrow: 1 }}
    >
      <ScrollView
        {...behaviour}
        horizontal
        onScroll={position.onAxisScroll('x')}
        onContentSizeChange={(width) => {
          position.content.current = { ...position.content.current, width };
        }}
        contentContainerStyle={{ padding, alignItems: 'flex-start' }}
        testID={`${testId}-sideways`}
      >
        {children(({ nativeEvent }) => noteHeight('content', nativeEvent.layout.height + 2 * padding))}
      </ScrollView>
    </ScrollView>
  );
}

/** The view that scrolls: one scroller, or for `both` a sideways one inside the vertical one. */
export function ScrollAreaViewport({
  regionLabel, orientation, disabled, loading, alwaysShowScrollbar, padding, empty, testId,
  setScroller, position, noteHeight, onResize, children,
}: ScrollAreaViewportProps): React.JSX.Element {
  const theme = useUiTheme();
  const { ring, handlers } = useOwnFocusRing();
  const [viewportWidth, setViewportWidth] = React.useState(0);
  const { palette } = theme;
  const text = { ...muiTypeStyle(theme, 'body1'), color: empty ? palette.text.secondary : palette.text.primary };
  const inside = Math.max(0, viewportWidth - 2 * padding);

  const measure = ({ nativeEvent: { layout } }: LayoutChangeEvent): void => {
    position.viewport.current = { width: layout.width, height: layout.height };
    setViewportWidth(layout.width);
    noteHeight('viewport', layout.height);
    onResize?.({ width: Math.max(0, layout.width - 2 * padding), height: Math.max(0, layout.height - 2 * padding) });
  };

  const behaviour: ScrollViewProps = {
    scrollEnabled: !disabled,
    nestedScrollEnabled: true,
    persistentScrollbar: alwaysShowScrollbar,
    keyboardShouldPersistTaps: 'handled',
    scrollEventThrottle: 16,
  };
  const region: ScrollViewProps = {
    ...behaviour,
    ...regionA11y(regionLabel, loading, disabled),
    ...handlers,
    onLayout: measure,
    testID: `${testId}-viewport`,
    style: [
      { opacity: loading ? SCROLL_AREA.loadingOpacity : 1, pointerEvents: disabled || loading ? 'none' : 'auto' },
      ring,
    ],
  };
  const wide = (onLayout?: (event: LayoutChangeEvent) => void) => (
    <WideContent width={inside} onLayout={onLayout}>
      {(maxWidth) => renderTextChildren(children, { ...text, maxWidth })}
    </WideContent>
  );

  if (orientation === 'horizontal') {
    return (
      <ScrollView {...region} ref={setScroller} horizontal onScroll={position.onScroll} contentContainerStyle={{ padding, alignItems: 'flex-start' }}>
        {wide()}
      </ScrollView>
    );
  }

  if (orientation === 'both') {
    return (
      <TwoWayScroller region={region} behaviour={behaviour} setScroller={setScroller} position={position} noteHeight={noteHeight} padding={padding} testId={testId}>
        {wide}
      </TwoWayScroller>
    );
  }

  return (
    <ScrollView
      {...region}
      ref={setScroller}
      automaticallyAdjustKeyboardInsets
      onScroll={position.onScroll}
      onContentSizeChange={(_width, height) => noteHeight('content', height)}
      contentContainerStyle={[
        { padding },
        empty && { flexGrow: 1, minHeight: SCROLL_AREA.emptyMinHeight + 2 * padding, alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      {renderTextChildren(children, text)}
    </ScrollView>
  );
}
