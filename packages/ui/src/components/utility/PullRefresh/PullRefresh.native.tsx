import * as React from 'react';
import { Text, View } from 'react-native';

import type { PullRefreshBaseProps } from './PullRefresh.base';
import { useAnnouncement } from '../../../platform/announce.native';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { RefreshScopeProvider, type RefreshScope } from '../../../platform/refresh-scope.native';
import { VISUALLY_HIDDEN_NATIVE_STYLE } from '../VisuallyHidden/VisuallyHidden.native';

/** The native `PullRefresh`: the shared contract, nothing more. */
export type PullRefreshProps = PullRefreshBaseProps;

/** Says that a refresh runs. It is there, and empty, before the first one. */
function RefreshStatus({ status, testID }: { status: string; testID?: string }): React.JSX.Element {
  const [said, setSaid] = React.useState('');
  React.useEffect(() => setSaid(status), [status]);
  useAnnouncement(said, 'polite');
  return (
    <View role="status" aria-live="polite" accessibilityLiveRegion="polite" testID={testID} style={VISUALLY_HIDDEN_NATIVE_STYLE}>
      <Text>{said}</Text>
    </View>
  );
}

/**
 * The native `PullRefresh`: the platform's own pull and spinner. Only the view
 * that scrolls knows it is at its top, so this draws no chip: it hands the
 * refresh to the outermost ui scroller inside.
 */
export function PullRefresh({
  children,
  enabled = true,
  refreshing,
  onRefresh,
  labels,
  offsetTop,
  dataTestId,
  indicatorTestId,
}: PullRefreshProps): React.JSX.Element {
  const live = enabled && onRefresh !== undefined;
  const offset = typeof offsetTop === 'number' ? offsetTop : 0;
  const scope = React.useMemo<RefreshScope>(
    () => ({ live, refreshing, onRefresh, offsetTop: offset, testID: indicatorTestId }),
    [live, refreshing, onRefresh, offset, indicatorTestId],
  );
  return (
    <>
      <RefreshScopeProvider value={scope}>{children}</RefreshScopeProvider>
      <RefreshStatus status={live && refreshing ? labels.refreshing : ''} testID={dataTestId} />
    </>
  );
}

(PullRefresh as InlineLevel).inlineLevel = seenThrough;
