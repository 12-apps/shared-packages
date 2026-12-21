import * as React from 'react';
import { Text, View } from 'react-native';

import { heatMapToneColors } from './heat-map-colors';
import { EM_DASH } from './heat-map-layout.base';
import { estimateText } from './heat-map-measure.base';
import type { HeatMapFit } from './heat-map-model';
import { readHeatMapCell } from './heat-map-reading';
import { HEAT_MAP_METRICS as M } from './HeatMap.metrics';
import { axisTextStyle, cellStyle, COLUMN_STYLE, figureStyle, ringStyle, weightOf } from './HeatMap.styles.native';
import type { HeatMapCell, HeatMapLabels, HeatMapProps } from './HeatMap.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

/** How the grid is drawn, as every part of it reads it. */
export interface HeatMapDraw {
  fit: HeatMapFit;
  scale: (px: number) => number;
}

/**
 * `data-*` for the shared stories and a script in a browser. react-native-web
 * takes them only through `dataSet`, which a device ignores.
 */
export function webData(dataSet: Record<string, string>): object {
  return { dataSet };
}

/** The unmeasured ring's distance from the cell's edge: the web's outline, whose offset is to its INNER edge. */
const RING_INSET = -(M.unmeasuredRingInset + M.unmeasuredRing);

/**
 * A dense column label, centred on its column whatever its width: it may reach
 * over the columns beside it, whose own labels are not drawn. Its box is twice
 * the estimate, so a device's wider font never cuts it.
 */
function DenseLabel({ label, draw: { fit, scale } }: { label: string; draw: HeatMapDraw }): React.JSX.Element {
  const theme = useUiTheme();
  const width = Math.ceil(2 * estimateText(label, scale(M.denseFontSize)));
  return (
    <View style={{ position: 'absolute', top: 0, left: '50%', width, marginLeft: -width / 2 }}>
      <Text numberOfLines={1} ellipsizeMode="clip" style={[axisTextStyle(theme, fit), { textAlign: 'center' }]}>
        {label}
      </Text>
    </View>
  );
}

/** One column header. An undrawn dense label is still its accessible name. */
export function ColumnHeader({
  label,
  drawn,
  draw,
}: {
  label: string;
  drawn: boolean;
  draw: HeatMapDraw;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { fit, scale } = draw;
  if (fit.dense) {
    return (
      <View
        accessible
        role="columnheader"
        aria-label={label}
        style={[COLUMN_STYLE, { height: scale(M.denseHeaderHeight) }]}
      >
        {drawn ? <DenseLabel label={label} draw={draw} /> : null}
      </View>
    );
  }
  return (
    <Text
      role="columnheader"
      aria-label={label}
      numberOfLines={1}
      ellipsizeMode="clip"
      style={[axisTextStyle(theme, fit), COLUMN_STYLE, { textAlign: 'center' }]}
    >
      {label}
    </Text>
  );
}

export interface ValueCellProps {
  cell: HeatMapCell | undefined;
  /** The cell's row and column as the DATA has them: "Seg, 10h". */
  place: string;
  figures: Pick<HeatMapProps, 'scale' | 'labels' | 'formatValue' | 'formatValueDense'>;
  draw: HeatMapDraw;
  testId: string;
}

/**
 * One figure cell: blank, "—", or the figure on its side's tint. A device
 * reads no table headers with a cell, so its name carries them.
 */
export function ValueCell({ cell, place, figures, draw, testId }: ValueCellProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fit, scale } = draw;
  const box = cellStyle(fit, scale);
  if (!cell) return <View role="cell" testID={testId} style={box} {...webData({ tone: 'blank' })} />;
  const { tone, above, drawn, name, unmeasured } = readHeatMapCell(cell, fit, figures);
  const { backgroundColor, color } = heatMapToneColors(tone, theme);
  return (
    <View
      accessible
      role="cell"
      aria-label={`${place}, ${name}`}
      testID={testId}
      style={[box, { backgroundColor }]}
      {...webData({ tone, ...(unmeasured ? { reason: 'unmeasured' } : {}) })}
    >
      <Text numberOfLines={1} ellipsizeMode="clip" style={figureStyle(theme, fit, color, above)}>
        {drawn}
      </Text>
      {unmeasured ? <View style={ringStyle(theme, RING_INSET, scale(M.radius) - RING_INSET)} /> : null}
    </View>
  );
}

interface LegendItemProps {
  text: string;
  swatch?: string;
  bold?: boolean;
  ring?: boolean;
  scale: HeatMapDraw['scale'];
  testId?: string;
}

/** One legend entry: its swatch (the plain dash has none) and its words, which wrap beside it. */
function LegendItem({ text, swatch, bold = false, ring = false, scale, testId }: LegendItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const side = scale(M.swatch);
  const radius = scale(M.swatchRadius);
  const caption = muiTypeStyle(theme, 'caption');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(0.75), maxWidth: '100%' }}>
      {swatch ? (
        <View style={{ width: side, height: side, borderRadius: radius, backgroundColor: swatch }}>
          {ring ? <View style={ringStyle(theme, -M.unmeasuredRing, radius + M.unmeasuredRing)} /> : null}
        </View>
      ) : null}
      <Text
        testID={testId}
        style={[
          caption,
          { color: theme.palette.text.secondary, flexShrink: 1 },
          bold ? { fontWeight: weightOf(theme.typography.weights.bold) } : null,
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

/** The legend: both sides and the "—", each with its own words (never colour alone). */
export function Legend({
  labels,
  unmeasured,
  scale,
  testId,
}: {
  labels: HeatMapLabels;
  /** Whether any drawn cell is unmeasured: its words join the legend only then. */
  unmeasured: boolean;
  scale: HeatMapDraw['scale'];
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const ground = (tone: 'above' | 'below' | 'empty'): string => heatMapToneColors(tone, theme).backgroundColor;
  const dash = labels.emptyValue ?? EM_DASH;
  return (
    <View
      // Every cell already says its side: the legend is for the eye.
      aria-hidden
      testID={`${testId}-legend`}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: theme.spacing(2),
        rowGap: theme.spacing(0.5),
        marginTop: theme.spacing(1),
      }}
    >
      <LegendItem text={labels.below} swatch={ground('below')} scale={scale} />
      <LegendItem text={labels.above} swatch={ground('above')} scale={scale} bold />
      <LegendItem text={`${dash} ${labels.empty}`} scale={scale} />
      {unmeasured && labels.unmeasured ? (
        <LegendItem
          text={`${dash} ${labels.unmeasured}`}
          swatch={ground('empty')}
          scale={scale}
          ring
          testId={`${testId}-legend-unmeasured`}
        />
      ) : null}
    </View>
  );
}
