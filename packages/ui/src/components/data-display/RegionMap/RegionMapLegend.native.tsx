import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { aroundInk } from './RegionMap.ink';
import { REGION_MAP_METRICS } from './RegionMap.metrics';
import type { RegionMapCopy } from './RegionMap.types';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

const M = REGION_MAP_METRICS.legend;

/** The hatch's lines, corner to corner: one at each pitch from the top left, along the diagonal. */
const HATCH_LINES = Array.from({ length: Math.ceil((M.swatch * Math.SQRT2) / M.linePitch) }, (_, index) => {
  const reach = Math.SQRT2 * (index * M.linePitch + M.line / 2);
  return `M${reach} 0L0 ${reach}`;
}).join('');

/** What the hatch, the dashed circle and the dot mean — in words. */
export function RegionMapLegend({
  copy,
  outermostMetres,
  showCenter,
  testId,
}: {
  copy: RegionMapCopy;
  outermostMetres: number | null;
  showCenter: boolean;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { radius, spacing } = theme;
  const ink = aroundInk(theme);
  const { fontScale } = useWindowDimensions();
  const swatch = { width: M.swatch * fontScale, height: M.swatch * fontScale };
  return (
    <View
      testID={`${testId}-legend`}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing(2), rowGap: spacing(0.5), marginTop: spacing(1) }}
    >
      <LegendItem text={copy.legendExcluded}>
        <View
          style={{
            ...swatch,
            borderWidth: 1,
            borderColor: ink.line,
            borderRadius: radius.md / 2,
            overflow: 'hidden',
            backgroundColor: ink.hatch,
          }}
        >
          <Svg {...swatch} viewBox={`0 0 ${M.swatch} ${M.swatch}`}>
            <Path d={HATCH_LINES} stroke={ink.line} strokeWidth={M.line} />
          </Svg>
        </View>
      </LegendItem>
      {outermostMetres === null ? null : (
        <LegendItem text={copy.legendCircle(outermostMetres)}>
          <View
            style={{ ...swatch, borderWidth: M.line * fontScale, borderStyle: 'dashed', borderColor: ink.circle, borderRadius: swatch.width / 2 }}
          />
        </LegendItem>
      )}
      {showCenter ? (
        <LegendItem text={copy.legendCenter}>
          <View
            style={{ width: M.dot * fontScale, height: M.dot * fontScale, borderRadius: (M.dot * fontScale) / 2, backgroundColor: ink.pin }}
          />
        </LegendItem>
      ) : null}
    </View>
  );
}

function LegendItem({ text, children }: { text: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(0.75), maxWidth: '100%' }}>
      {children}
      <Text style={{ ...muiTypeStyle(theme, 'caption'), color: aroundInk(theme).quiet, flexShrink: 1 }}>{text}</Text>
    </View>
  );
}
