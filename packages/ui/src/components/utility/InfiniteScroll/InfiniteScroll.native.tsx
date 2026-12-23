import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { ScrollView, StyleSheet, type DimensionValue } from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { RefreshScopeProvider, useScrollerRefresh } from '../../../platform/refresh-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';

import { useLoadMore } from './InfiniteScroll.load';
import { INFINITE_SCROLL } from './InfiniteScroll.metrics';
import {
  DefaultEndMessage,
  DefaultError,
  DefaultLoader,
  dp,
  Sentinel,
} from './InfiniteScroll.parts.native';
import { useEndReach } from './InfiniteScroll.reach.native';
import type { InfiniteScrollProps } from './InfiniteScroll.types.native';

const PX = /^(-?\d+(?:\.\d+)?)px$/;

/**
 * The `horizontal` variant's width, read as the web reads it: unset (or 0)
 * fills the parent, a number of 1 or less is a fraction, a larger number is
 * design px on the type scale; a string is as given — `'40%'` and `'auto'`
 * directly, `'240px'` as 240 dp.
 */
export const horizontalWidth = (
  theme: UiTheme,
  width: number | string | undefined,
): DimensionValue => {
  if (!width) return '100%';
  if (typeof width === 'number') return width <= 1 ? `${width * 100}%` : dp(theme, width);
  const px = PX.exec(width.trim());
  return px ? Number(px[1]) : (width as DimensionValue);
};

type ReachLoadArgs = Omit<Parameters<typeof useLoadMore>[0], 'isIntersecting'>;

/**
 * The web's load hook, asked by a reach instead of an observer: `isIntersecting`
 * stays false, and a scroll report that finds the end calls the answer, once
 * per reach (useEndReach). It answers whether a page was asked for: a report
 * dropped while one is in flight, while `loading`, with an error or at the end
 * does not spend the reach.
 */
const useReachLoad = (args: ReachLoadArgs): (() => boolean) => {
  const { handleLoadMore, ready } = useLoadMore({ ...args, isIntersecting: false });
  const { loading } = args;
  const latest = useRef({ handleLoadMore, ready, loading });
  useLayoutEffect(() => {
    latest.current = { handleLoadMore, ready, loading };
  });
  return useCallback(() => {
    const now = latest.current;
    if (now.loading || !now.ready()) return false;
    void now.handleLoadMore();
    return true;
  }, []);
};

/**
 * THE NATIVE INFINITE SCROLL OWNS ITS SCROLL VIEW.
 *
 * On the web an ancestor scrolls and an observer watches a sentinel; React
 * Native has no observer and a view cannot see its ancestor's scroll, so this
 * build is the scroll view, and asks for the next page once its end is within
 * `threshold`. What happens next — no double load, `hasMore`, `error` — is the
 * same hook the web runs (`InfiniteScroll.load.ts`).
 */
export const InfiniteScroll: React.FC<InfiniteScrollProps> = ({
  children,
  variant = 'default',
  hasMore,
  loading,
  threshold,
  loadMore,
  loader,
  loadingText,
  endText,
  endMessage,
  error,
  errorText,
  errorComponent,
  onError,
  style,
  testID,
  width,
  testMode = false,
  testTriggerRef,
}) => {
  const theme = useUiTheme();
  const horizontal = variant === 'horizontal';
  // The top of `reverse` is where the older items load.
  const { refreshControl, inside } = useScrollerRefresh({ eligible: variant === 'default' });
  const reach = dp(theme, threshold ?? INFINITE_SCROLL.threshold);
  const onReach = useReachLoad({
    hasMore,
    loading,
    error,
    loadMore,
    onError,
    testMode,
    testTriggerRef,
  });
  const { onLayout, onContentSizeChange, onScroll } = useEndReach({
    horizontal,
    prepends: variant === 'reverse',
    reach,
    off: testMode,
    failed: Boolean(error),
    onReach,
  });

  // The tail of the list is one of four things: the end message, an error, a
  // spinner, or the sentinel the scroll reaches.
  const tail = (() => {
    if (!hasMore) return endMessage || <DefaultEndMessage endText={endText} />;
    if (error) return errorComponent || <DefaultError error={error} errorText={errorText} />;
    if (loading) return loader || <DefaultLoader loadingText={loadingText} />;
    return <Sentinel horizontal={horizontal} />;
  })();

  return (
    <ScrollView
      testID={testID}
      refreshControl={refreshControl}
      horizontal={horizontal}
      style={[horizontal ? { width: horizontalWidth(theme, width), flexGrow: 0 } : null, style]}
      contentContainerStyle={variant === 'reverse' ? styles.reverse : undefined}
      scrollEventThrottle={16}
      onLayout={onLayout}
      onContentSizeChange={onContentSizeChange}
      onScroll={onScroll}
    >
      <RefreshScopeProvider value={inside}>
        {variant === 'reverse' ? tail : null}
        {children}
        {variant === 'reverse' ? null : tail}
      </RefreshScopeProvider>
    </ScrollView>
  );
};

/** The web's is a `display: flex` box, full width or the one `width` sets, in every variant: a line of its own. */
(InfiniteScroll as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  // As the web lays `reverse` out: the tail first in the tree, drawn at the bottom.
  reverse: { flexDirection: 'column-reverse' },
});
