import * as React from 'react';
import { Platform, RefreshControl, type RefreshControlProps } from 'react-native';

import { useUiTheme } from '../provider/use-ui-theme.native';

/** What `PullRefresh` hands the scroller that will take the pull. */
export interface RefreshScope {
  /** There is a pull to take: it is enabled, and somebody listens. */
  live: boolean;
  refreshing: boolean;
  onRefresh?: () => void;
  /** How far down the spinner starts, in dp. */
  offsetTop: number;
  testID?: string;
}

const RefreshScopeContext = React.createContext<RefreshScope | null>(null);

/** Gives `value` to the scrollers inside; `null` hides the pull from them. */
export const RefreshScopeProvider = RefreshScopeContext.Provider;

/**
 * What an overlay draws a caller's content in: a list in an open Drawer never
 * refreshes the page behind it.
 *
 * `when` is for a piece that is an overlay only at times. While it is one, the
 * scrollers inside get the page's scope with nothing to take, and not no scope:
 * on Android a scroller that loses its control is mounted again, with all it holds.
 */
export function NoRefreshScope({ when, children }: { when?: boolean; children: React.ReactNode }): React.JSX.Element {
  const outside = React.useContext(RefreshScopeContext);
  const idle = React.useMemo(() => outside && { ...outside, live: false }, [outside]);
  const atTimes = when ? idle : outside;
  return <RefreshScopeProvider value={when === undefined ? null : atTimes}>{children}</RefreshScopeProvider>;
}

interface ScrollerRefresh {
  refreshControl: React.ReactElement<RefreshControlProps> | undefined;
  /** The scope for what the scroller holds. */
  inside: RefreshScope | null;
}

/**
 * The refresh control a scroller hands its `ScrollView`, or none.
 *
 * `eligible: false` is a scroller with no top to pull from: it takes nothing, and
 * the scope goes through it. `pullable: false` is one that cannot be moved now:
 * it keeps the pull from the scrollers inside, and shows a refresh that runs.
 */
export function useScrollerRefresh({ eligible = true, pullable = true } = {}): ScrollerRefresh {
  const scope = React.useContext(RefreshScopeContext);
  const { palette } = useUiTheme();
  if (scope === null || !eligible) return { refreshControl: undefined, inside: scope };

  const { live, refreshing, onRefresh, offsetTop, testID } = scope;
  // Android's control wraps the scroller, so taking it away would mount the page
  // again. iOS ignores `enabled`, and its control stands beside the content.
  if (!live && Platform.OS === 'ios') return { refreshControl: undefined, inside: null };
  return {
    refreshControl: (
      <RefreshControl
        testID={testID}
        enabled={live && pullable}
        refreshing={live && refreshing}
        onRefresh={() => {
          if (live && !refreshing) onRefresh?.();
        }}
        progressViewOffset={offsetTop}
        tintColor={palette.text.secondary}
        colors={[palette.primary.main]}
        progressBackgroundColor={palette.background.paper}
      />
    ),
    inside: null,
  };
}
