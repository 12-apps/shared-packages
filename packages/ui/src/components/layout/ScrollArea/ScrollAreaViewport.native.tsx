import * as React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type FocusEvent,
  type LayoutChangeEvent,
  type ScrollViewProps,
  type ViewStyle,
} from 'react-native';

import type { ScrollOrientation } from './ScrollArea.base';
import { NATIVE_LOADING_OPACITY, SCROLL_AREA } from './ScrollArea.metrics';
import type { useScrollPosition } from './ScrollArea.hooks.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { RefreshScopeProvider, useScrollerRefresh } from '../../../platform/refresh-scope.native';
import { ScrollScope } from '../../../platform/scroll-scope.native';
import { useFieldScroller } from '../../../platform/field-scroller.native';
import { hearsTaps, noteDrag } from '../../../platform/scroll-since-tap.native';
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

/**
 * One element of a browser scrolls both ways, and React Native's `ScrollView`
 * one: there a diagonal swipe or wheel moves both axes, a press is the
 * browser's alone, and so are the arrow keys. A device needs two scrollers.
 */
const SCROLLS_BOTH_WAYS = { flexDirection: 'row', overflowX: 'auto' } as unknown as ViewStyle;

const directionLook = (orientation: ScrollOrientation): ViewStyle | undefined =>
  Platform.OS === 'web' && orientation === 'both' ? SCROLLS_BOTH_WAYS : undefined;

/** The scroller's own look. */
const regionLook = (loading: boolean, disabled: boolean): ViewStyle => ({
  pointerEvents: disabled || loading ? 'none' : 'auto',
  // The ring is drawn over the content: without this a browser adds its own around it,
  // and its `auto` style pays no heed to the width.
  outlineStyle: 'solid',
  outlineWidth: 0,
});

/**
 * The content fades, not the scroller: in a browser a refresh control wraps the
 * scroller in a copy of its style, which would fade the content twice.
 */
const contentFade = (loading: boolean): ViewStyle => ({ opacity: loading ? NATIVE_LOADING_OPACITY : 1 });

/**
 * The focus of the area itself: a focused field inside it draws its own ring.
 * `host` names the native view that can hold it: a view that is replaced takes
 * its focus with it, and does not always say so.
 */
function useOwnFocus(host: string): { focused: boolean; handlers: Pick<ScrollViewProps, 'onFocus' | 'onBlur'> } {
  const { focused, handlers } = useFocusRing();
  const [focusedHost, setFocusedHost] = React.useState(host);
  if (focusedHost !== host) {
    setFocusedHost(host);
    handlers.onBlur();
  }
  return {
    focused,
    handlers: {
      onFocus: (event: FocusEvent) => {
        if (event.target === event.currentTarget) handlers.onFocus(event);
      },
      onBlur: handlers.onBlur,
    },
  };
}

/**
 * The ring, over the content and still while it scrolls: drawn by the scroller
 * itself it would lie under any content that has a background.
 */
function FocusRing({ testId }: { testId: string }): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View
      aria-hidden
      testID={testId}
      style={[StyleSheet.absoluteFill, { pointerEvents: 'none', borderWidth: SCROLL_AREA.focusRing.width, borderColor: palette.primary.main }]}
    />
  );
}

interface SidewaysScrollerProps extends Pick<ScrollAreaViewportProps, 'position' | 'noteHeight' | 'padding' | 'testId'> {
  /** What it does like the vertical scroller around it. */
  behaviour: ScrollViewProps;
  /** The area's width without its padding: the content is at least this wide. */
  inside: number;
  children: React.ReactNode;
}

/** The sideways scroller of a device's two-way area, inside the vertical one: React Native's scrolls one way only. */
function SidewaysScroller({
  behaviour, position, noteHeight, padding, inside, testId, children,
}: SidewaysScrollerProps): React.JSX.Element {
  return (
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
      <View style={{ minWidth: inside }} onLayout={({ nativeEvent }) => noteHeight('content', nativeEvent.layout.height + 2 * padding)}>
        {children}
      </View>
    </ScrollView>
  );
}

/** How the content lies in the scroller that carries the region. */
function contentBox({ orientation, padding, empty, viewportWidth, nested }: Pick<ScrollAreaViewportProps, 'orientation' | 'padding' | 'empty'> & {
  viewportWidth: number;
  nested: boolean;
}): ViewStyle {
  // The sideways scroller fills a taller area, so a swipe under short content moves it too.
  if (nested) return { flexGrow: 1 };
  // As wide as its widest line, and no narrower than the area.
  if (orientation === 'both') return { padding, minWidth: '100%', flexShrink: 0, alignSelf: 'flex-start' };
  // A column, as in a vertical area, at least as wide as the area.
  if (orientation === 'horizontal') return { padding, minWidth: viewportWidth, flexDirection: 'column' };
  if (!empty) return { padding };
  return { padding, flexGrow: 1, minHeight: SCROLL_AREA.emptyMinHeight + 2 * padding, alignItems: 'center', justifyContent: 'center' };
}

/** Android scrolls sideways with a native view of its own; elsewhere the view is the same. */
const focusHost = (sideways: boolean): string => (Platform.OS === 'android' && sideways ? 'sideways' : 'down');

/** A disabled or loading area keeps the pull, and cannot be pulled. */
const canBePulled = (disabled: boolean, loading: boolean): boolean => !disabled && !loading;

/**
 * The view that scrolls. It is the same one for every direction, so it keeps the
 * keyboard's focus, and its content what was typed, when the direction changes;
 * on a device `both` puts the content in a sideways scroller of its own.
 */
export function ScrollAreaViewport({
  regionLabel, orientation, disabled, loading, alwaysShowScrollbar, padding, empty, testId,
  setScroller, position, noteHeight, onResize, children,
}: ScrollAreaViewportProps): React.JSX.Element {
  const theme = useUiTheme();
  const nested = orientation === 'both' && Platform.OS !== 'web';
  const sideways = orientation === 'horizontal';
  const { focused, handlers } = useOwnFocus(focusHost(sideways));
  const [viewportWidth, setViewportWidth] = React.useState(0);
  const { palette } = theme;
  const { refreshControl, inside: scope } = useScrollerRefresh({ eligible: !sideways, pullable: canBePulled(disabled, loading) });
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
  const { at, props: own } = useFieldScroller();
  const setNode = React.useCallback((node: ScrollView | null) => {
    setScroller(node);
    own.ref(node);
  }, [setScroller, own]);
  const region: ScrollViewProps = {
    ...behaviour,
    ...regionA11y(regionLabel, loading, disabled),
    ...handlers,
    onLayout: measure,
    testID: `${testId}-viewport`,
    style: [regionLook(loading, disabled), directionLook(orientation)],
  };
  // Bare text beside a sideways scroll wraps at the area's width.
  const maxWidth = orientation !== 'vertical' && inside > 0 ? inside : undefined;
  const content = renderTextChildren(children, { ...text, maxWidth });

  return (
    // As much of the area as the scroller takes, so the ring lies on what is seen of it.
    <View style={{ flexGrow: 1, flexShrink: 1 }}>
      <ScrollView
        {...region}
        {...hearsTaps}
        onScrollBeginDrag={sideways ? undefined : noteDrag}
        ref={setNode}
        refreshControl={refreshControl}
        {...(sideways ? { horizontal: true } : { automaticallyAdjustKeyboardInsets: true })}
        onScroll={nested ? position.onAxisScroll('y') : position.onScroll}
        onContentSizeChange={(_width, height) => {
          position.content.current = { ...position.content.current, height };
          if (!nested) noteHeight('content', height);
        }}
        contentContainerStyle={[contentBox({ orientation, padding, empty, viewportWidth, nested }), contentFade(loading)]}
      >
        <RefreshScopeProvider value={scope}>
          <ScrollScope at={at} when={!sideways}>
            {nested ? (
              <SidewaysScroller behaviour={behaviour} position={position} noteHeight={noteHeight} padding={padding} inside={inside} testId={testId}>
                {content}
              </SidewaysScroller>
            ) : content}
          </ScrollScope>
        </RefreshScopeProvider>
      </ScrollView>
      {focused && <FocusRing testId={`${testId}-focus`} />}
    </View>
  );
}
