import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { asPage } from '../../../platform/as-page.native';

import { TOOLTIP } from './Chart.metrics';
import { tooltipSurface } from './chart-look.native';
import type { ChartPoint } from './chart-paths';
import type { RowWords } from './chart-reading.base';
import { tooltipPlace, type ChartTarget } from './chart-target.base';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';

interface ChartTooltipProps {
  words: RowWords;
  colorOf: (index: number) => string;
  anchor: ChartPoint;
  frame: ChartTarget['frame'];
  /** The chart's box, which the tooltip never leaves sideways. */
  room: { width: number; height: number };
  testID: string;
}

/**
 * A pressed row's values, beside it. Hidden from a screen reader: the plot's
 * own name says every row in the same words. Unseen until its size is known,
 * since its place depends on it.
 */
export const ChartTooltip = asPage(function ChartTooltip({ words, colorOf, anchor, frame, room, testID }: ChartTooltipProps): React.JSX.Element {
  const theme = useUiTheme();
  const { measureProps, width, height } = useMeasure();
  const known = width !== null && height !== null;
  const { x, y } = known ? tooltipPlace(anchor, { width, height }, frame, room) : { x: 0, y: 0 };
  const body = muiTypeStyle(theme, 'body2');
  const quiet = { color: theme.palette.text.secondary };
  return (
    <View
      {...measureProps}
      testID={testID}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, tooltipSurface(theme), { maxWidth: room.width, transform: [{ translateX: x }, { translateY: y }] }, known ? null : styles.unseen]}
    >
      {words.place ? (
        <Text style={[muiTypeStyle(theme, 'caption'), quiet, { marginBottom: theme.spacing(TOOLTIP.labelGapUnits) }]}>{words.place}</Text>
      ) : null}
      {words.values.map(({ name, value, index }) => (
        <View key={index} style={[styles.row, { gap: theme.spacing(TOOLTIP.gapUnits) }]}>
          <View style={[styles.swatch, { backgroundColor: colorOf(index) }]} />
          <Text style={[body, quiet, styles.name]}>{name}</Text>
          {/* Never narrower than its text, up to half of the chart: a name wraps before a value does. */}
          <Text style={[body, styles.value, { color: theme.palette.text.primary, maxWidth: room.width / 2 }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  unseen: { opacity: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  swatch: { width: TOOLTIP.swatch, height: TOOLTIP.swatch, borderRadius: TOOLTIP.swatchRadius, flexShrink: 0 },
  name: { flexShrink: 1 },
  value: { fontWeight: '600', marginLeft: 'auto', flexShrink: 0 },
});
