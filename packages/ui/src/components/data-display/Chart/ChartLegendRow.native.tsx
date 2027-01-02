import * as React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_TYPE, muiTypeStyle } from '../../../tokens/mui-type';

export interface LegendEntry {
  name: string;
  color: string;
  dashed: boolean;
}

/** `theme.spacing` units and px, as the web's `ChartLegendContent`. */
const LEGEND = { topUnits: 1, gapUnits: 2, itemGapUnits: 0.75, square: 10, radius: 2, rule: 16, ruleThick: 2 } as const;

/** One row's height, until the legend has been laid out. */
export const legendRowPx = (spacing: (units: number) => number, fontScale: number): number =>
  spacing(LEGEND.topUnits) + MUI_TYPE.caption.fontSize * MUI_TYPE.caption.lineHeight * fontScale;

function Swatch({ color, dashed }: Omit<LegendEntry, 'name'>): React.JSX.Element {
  if (!dashed) return <View style={{ width: LEGEND.square, height: LEGEND.square, borderRadius: LEGEND.radius, backgroundColor: color }} />;
  return (
    <View {...webData({ legendDashed: 'true' })}>
      <Svg width={LEGEND.rule} height={LEGEND.ruleThick}>
        <Path d={`M0,${LEGEND.ruleThick / 2}H${LEGEND.rule}`} stroke={color} strokeWidth={LEGEND.ruleThick} strokeDasharray="6 4" />
      </Svg>
    </View>
  );
}

/** What each colour is, in the web's order: by name. */
export function ChartLegendRow({ entries, word, testID }: { entries: readonly LegendEntry[]; /** The names' colour. */ word: string; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  const sorted = [...entries].sort((a, b) => Number(a.name > b.name) - Number(a.name < b.name));
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: theme.spacing(LEGEND.gapUnits),
        paddingTop: theme.spacing(LEGEND.topUnits),
      }}
    >
      {sorted.map((entry, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(LEGEND.itemGapUnits), flexShrink: 1 }}>
          <Swatch color={entry.color} dashed={entry.dashed} />
          <Text style={{ ...muiTypeStyle(theme, 'caption'), color: word, flexShrink: 1 }}>{entry.name}</Text>
        </View>
      ))}
    </View>
  );
}
