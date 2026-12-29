import * as React from 'react';
import { ActivityIndicator, Text, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PULL_REFRESH_Z_INDEX, type PullRefreshIndicatorBaseProps } from './PullRefresh.base';
import { PULL_REFRESH, PULL_REFRESH_GLYPH } from './PullRefresh.metrics';
import { asPage } from '../../../platform/as-page.native';
import { useAnnouncement } from '../../../platform/announce.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { VISUALLY_HIDDEN_NATIVE_STYLE } from '../VisuallyHidden/VisuallyHidden.native';

/** The native `PullRefreshIndicator`: the shared contract, nothing more. */
export type PullRefreshIndicatorProps = PullRefreshIndicatorBaseProps;

const PLACE: ViewStyle = {
  position: 'absolute',
  left: '50%',
  marginLeft: -PULL_REFRESH.chip / 2,
  width: PULL_REFRESH.chip,
  height: PULL_REFRESH.chip,
  borderRadius: PULL_REFRESH.chip / 2,
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
};

/** The web takes a CSS length and a named layer too; here only a number says where. */
function placeAt(offsetTop: PullRefreshIndicatorProps['offsetTop'], zIndex: PullRefreshIndicatorProps['zIndex']): ViewStyle {
  return {
    top: typeof offsetTop === 'number' ? offsetTop : 0,
    zIndex: typeof zIndex === 'number' ? zIndex : PULL_REFRESH_Z_INDEX,
  };
}

/**
 * The chip alone, for a host that follows the finger itself: `PullRefresh` shows
 * the platform's own spinner. It is drawn out or away, by its phase.
 */
const Indicator = React.forwardRef<View, PullRefreshIndicatorProps>(
  ({ phase, status, offsetTop, zIndex, dataTestId }, ref) => {
    const { palette } = useUiTheme();
    const [said, setSaid] = React.useState('');
    React.useEffect(() => setSaid(status), [status]);
    useAnnouncement(said, 'polite');
    const ink = phase === 'armed' ? palette.primary.main : palette.text.secondary;
    return (
      <View
        ref={ref}
        testID={dataTestId}
        style={[
          PLACE,
          placeAt(offsetTop, zIndex),
          // The box's own paint goes, not its opacity: iOS skips a live region in a clear view.
          phase === 'idle' ? null : { backgroundColor: palette.background.paper, boxShadow: ELEVATION_SHADOWS[PULL_REFRESH.elevation] },
        ]}
      >
        {phase === 'refreshing' ? <ActivityIndicator size={PULL_REFRESH.glyph} color={ink} /> : null}
        {phase === 'pulling' || phase === 'armed' ? (
          <Svg
            width={PULL_REFRESH.glyph}
            height={PULL_REFRESH.glyph}
            viewBox="0 0 24 24"
            aria-hidden
            style={phase === 'armed' ? { transform: [{ rotate: '180deg' }] } : undefined}
          >
            <Path
              d={PULL_REFRESH_GLYPH.arrow}
              fill="none"
              stroke={ink}
              strokeWidth={PULL_REFRESH.stroke}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
        <View role="status" aria-live="polite" accessibilityLiveRegion="polite" style={VISUALLY_HIDDEN_NATIVE_STYLE}>
          <Text>{said}</Text>
        </View>
      </View>
    );
  },
);

Indicator.displayName = 'PullRefreshIndicator';
(Indicator as InlineLevel).inlineLevel = true;

/** Its paper is the page's, wherever it is put. */
export const PullRefreshIndicator = asPage(Indicator);
