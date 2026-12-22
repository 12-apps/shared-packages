import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { REGION_MAP_METRICS } from './RegionMap.metrics';
import type { RegionMapCopy } from './RegionMap.types';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';

const M = REGION_MAP_METRICS.legend;

/** The hatch's stripes, corner to corner: one at each pitch from the top left, along the diagonal. */
const STRIPES = Array.from({ length: Math.ceil((M.swatch * Math.SQRT2) / M.stripePitch) }, (_, index) => {
  const reach = Math.SQRT2 * (index * M.stripePitch + M.stripe / 2);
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
  const { palette, radius, spacing } = useUiTheme();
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
            borderColor: palette.text.secondary,
            borderRadius: radius.md / 2,
            overflow: 'hidden',
            backgroundColor: alpha(palette.text.primary, REGION_MAP_METRICS.hatch.groundAlpha),
          }}
        >
          <Svg {...swatch} viewBox={`0 0 ${M.swatch} ${M.swatch}`}>
            <Path d={STRIPES} stroke={palette.text.secondary} strokeWidth={M.stripe} />
          </Svg>
        </View>
      </LegendItem>
      {outermostMetres === null ? null : (
        <LegendItem text={copy.legendCircle(outermostMetres)}>
          <View
            style={{ ...swatch, borderWidth: M.stripe * fontScale, borderStyle: 'dashed', borderColor: palette.info.main, borderRadius: swatch.width / 2 }}
          />
        </LegendItem>
      )}
      {showCenter ? (
        <LegendItem text={copy.legendCenter}>
          <View
            style={{ width: M.dot * fontScale, height: M.dot * fontScale, borderRadius: (M.dot * fontScale) / 2, backgroundColor: palette.primary.main }}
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
      <Text style={{ ...muiTypeStyle(theme, 'caption'), color: theme.palette.text.secondary, flexShrink: 1 }}>{text}</Text>
    </View>
  );
}
