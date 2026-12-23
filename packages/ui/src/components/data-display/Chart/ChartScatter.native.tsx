import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

import { chartAnimationMs, resolveSeries, SCATTER } from './Chart.metrics';
import { AxisLines, AxisTexts, ChartGrid } from './ChartAxes.native';
import { ChartFrame, useLegendRoom, type ChartPlotProps } from './ChartFrame.native';
import { plotFits, type CartesianLayout } from './chart-cartesian';
import { drawnMargin, useCartesian } from './chart-geometry.native';
import { chartPalette } from './chart-look.native';
import { Fade, useDrawIn } from './chart-motion.native';
import { circlePath } from './chart-paths';
import { rowWords, seriesName } from './chart-reading.base';
import { scatterTarget } from './chart-target.base';
import { useChartText } from './chart-text.native';

type Cartesian = ReturnType<typeof useCartesian>;

interface ScatterLayersProps extends ChartPlotProps {
  layout: CartesianLayout;
  texts: Cartesian['texts'];
  color: string;
}

function ScatterLayers({ chart, width, height, layout, texts, color }: ScatterLayersProps): React.JSX.Element {
  const progress = useDrawIn(chartAnimationMs(chart));
  const dots = layout.marks.flatMap((mark) => mark.points);
  return (
    <>
      {chart.showCartesianGrid === false ? null : <ChartGrid layout={layout} variant={chart.variant} width={width} height={height} />}
      <AxisLines layout={layout} width={width} height={height} />
      <Fade progress={progress}>
        <Svg width={width} height={height}>
          {/* One path: a year of days is one view, not hundreds. */}
          <Path d={dots.map((dot) => circlePath(dot, SCATTER.dotRadius)).join('')} fill={color} />
        </Svg>
      </Fade>
      <AxisTexts layout={layout} xAxisLabel={chart.xAxisLabel} yAxisLabel={chart.yAxisLabel} {...texts} />
    </>
  );
}

/** A dot a row: the first series only, as on the web. */
export function ChartScatter(props: ChartPlotProps): React.JSX.Element {
  const { chart, width, height } = props;
  const text = useChartText(chart);
  const xAxisKey = chart.xAxisKey ?? 'name';
  const palette = chartPalette(text.theme, chart.variant, chart.colors);
  const series = resolveSeries(chart.data, chart.series, xAxisKey, palette).slice(0, 1);
  // The web's dots take the palette's first colour, whatever the series says.
  const color = palette[0] ?? text.theme.palette.primary.main;
  const room = useLegendRoom(chart.showLegend !== false && series.length > 0);
  const { layout, texts, margin } = useCartesian(props, text, {
    kind: 'line',
    series,
    legendPx: room.px,
    banded: true,
    plotFrom: drawnMargin(chart, text.fontScale).left + SCATTER.axisWidth * text.fontScale,
  });
  const words = { series, xAxisKey, formatValue: chart.valueFormatter ?? String };
  const fits = plotFits(layout.plot);

  return (
    <ChartFrame
      {...props}
      text={text}
      room={room}
      margin={margin}
      entries={series.map((one) => ({ name: seriesName(one), color, dashed: false }))}
      colorOf={() => color}
      heads={[chart.xAxisLabel, chart.yAxisLabel]}
      rows={chart.data.map((row) => rowWords(row, words))}
      plot={fits ? <ScatterLayers {...props} layout={layout} texts={texts} color={color} /> : null}
      target={fits ? scatterTarget(layout, layout.marks[0]?.byRow ?? [], { width, height }) : null}
    />
  );
}
