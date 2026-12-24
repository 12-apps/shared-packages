import * as React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { plotHeightPx } from './Chart.metrics';
import type { ChartProps, ChartType } from './Chart.types.native';
import { ChartCartesian } from './ChartCartesian.native';
import type { ChartPlotProps } from './ChartFrame.native';
import { ChartPie } from './ChartPie.native';
import { ChartRadar } from './ChartRadar.native';
import { ChartScatter } from './ChartScatter.native';
import { accentOf, chartGround, subtitleStyle, surfaceStyle, titleStyle } from './chart-look.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PulseRing } from '../../../platform/pulse-ring.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import { Progress } from '../Progress/Progress.native';

/** Each type's drawing. A new type is a line here and its name in `ChartType`. */
const PLOTS: Record<ChartType, React.ComponentType<ChartPlotProps>> = {
  line: ChartCartesian,
  bar: ChartCartesian,
  area: ChartCartesian,
  composed: ChartCartesian,
  pie: ChartPie,
  radar: ChartRadar,
  scatter: ChartScatter,
};

/** The web's `pulse` keyframes. */
const PULSE = { spread: 20, durationMs: 2000, fadeAt: 0.7, opacity: 0.4 } as const;
/** MUI's `CircularProgress`. */
const SPINNER_PX = 40;

function ChartHeader({ title, subtitle, variant, testID }: Pick<ChartProps, 'title' | 'subtitle' | 'variant'> & { testID: string }): React.JSX.Element | null {
  const theme = useUiTheme();
  if (!title && !subtitle) return null;
  return (
    <View testID={`${testID}-header`} style={{ marginBottom: theme.spacing(2) }}>
      {title ? (
        <Text role="heading" aria-level={6} testID={`${testID}-title`} style={titleStyle(theme, variant)}>
          {title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text testID={`${testID}-subtitle`} style={subtitleStyle(theme, variant)}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/** The plot's box: it learns its size from its layout and draws once it has one. */
function ChartBox({ chart, height, testID }: { chart: ChartProps; height: number; testID: string }): React.JSX.Element {
  const { measureProps, width, height: drawn } = useMeasure();
  const Plot = PLOTS[chart.type ?? 'line'] as React.ComponentType<ChartPlotProps> | undefined;
  const plotHeight = chart.fillHeight ? drawn : height;
  return (
    <View
      {...measureProps}
      testID={`${testID}-container`}
      style={[chart.fillHeight ? styles.fill : { height }, { width: chart.responsive === false ? (chart.width ?? '100%') : '100%' }]}
    >
      {Plot && width && plotHeight ? <Plot chart={chart} width={width} height={plotHeight} testID={testID} /> : null}
    </View>
  );
}

/** The native `Chart`: the web's numbers (`chart-cartesian`, `chart-polar`) drawn with `react-native-svg`. */
export function Chart(props: ChartProps): React.JSX.Element {
  const theme = useUiTheme();
  const page = usePageTheme();
  const { fontScale } = useWindowDimensions();
  const testID = resolveTestId(props, 'chart') ?? 'chart';
  const height = plotHeightPx(props.size, props.height) * fontScale;
  const surface = surfaceStyle(page, props);
  const ground = page === theme ? {} : chartGround(surface, props);
  const pulse = props.pulse ? (
    <PulseRing color={accentOf(theme, props.color).main} radius={theme.spacing(1)} testID={`${testID}-pulse`} {...PULSE} />
  ) : null;

  if (props.loading) {
    return (
      <View testID={`${testID}-loading`} style={[surface, styles.loading, { height }]}>
        {/* `Progress` keeps to its parent's start, so it gets a parent of its own size to be centred. */}
        <OnPageTheme {...ground}>
          <View>
            <Progress variant="circular" circularSize={SPINNER_PX} color={props.color ?? 'primary'} data-testid={`${testID}-loading-spinner`} />
          </View>
        </OnPageTheme>
        {pulse}
      </View>
    );
  }

  return (
    <View testID={testID} style={[surface, { padding: theme.spacing(2) }, props.fillHeight ? styles.stretch : null, props.style]}>
      <OnPageTheme {...ground}>
        <ChartHeader title={props.title} subtitle={props.subtitle} variant={props.variant} testID={testID} />
        <ChartBox chart={props} height={height} testID={testID} />
      </OnPageTheme>
      {pulse}
    </View>
  );
}

/** Loading, it draws a spinner in place of the plot, so there is nothing to press. */
(Chart as NoPressRuled<ChartProps>).takesNoPressWith = ({ loading, onClick }) => Boolean(loading && onClick);
(Chart as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  loading: { justifyContent: 'center', alignItems: 'center' },
  stretch: { height: '100%' },
  fill: { flex: 1, minHeight: 0 },
});
