import * as React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { HIGHLIGHT_WASH_ALPHA } from './Code.metrics';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { pageAround } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';

/** The two ends of `highlight`'s ground. */
export const highlightWashes = ({ palette }: UiTheme): [string, string] => [
  alpha(tintOf(palette.primary), HIGHLIGHT_WASH_ALPHA),
  alpha(tintOf(palette.secondary), HIGHLIGHT_WASH_ALPHA),
];

/** `highlight`'s ground: primary to secondary at 10%, corner to corner, stretched from a unit box. */
export function HighlightFill({ theme }: { theme: UiTheme }): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `code${React.useId().replace(/\W/g, '')}`;
  const [from, to] = highlightWashes(theme);
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

/** What stands on a ground this block paints, inside a filled surface; on the page the theme is the page's already. */
export function OnGround({ fills, children }: { fills: readonly string[]; children: React.ReactNode }): React.JSX.Element {
  const filled = pageAround(useUiTheme()) !== undefined;
  return (
    <OnPageTheme paper={false} fill={filled ? { fills } : undefined}>
      {children}
    </OnPageTheme>
  );
}
