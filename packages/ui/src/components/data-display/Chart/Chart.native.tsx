import * as React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { glowOf } from './Chart.ink';
import { plotHeightPx } from './Chart.metrics';
import type { ChartProps, ChartType } from './Chart.props.native';
import { ChartCartesian } from './ChartCartesian.native';
import type { ChartPlotProps } from './ChartFrame.native';
import { ChartPie } from './ChartPie.native';
import { ChartRadar } from './ChartRadar.native';
import { ChartScatter } from './ChartScatter.native';
import { accentOf, inkOfChart, subtitleStyle, surfaceStyle, titleStyle } from './chart-look.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PulseRing } from '../../../platform/pulse-ring.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId } from '../../../platform/test-id';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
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

/** The theme the spinner is drawn in: its role is the one held on the chart's card. */
function spinnerTheme(theme: UiTheme, chart: ChartProps): UiTheme {
  const role = { ...accentOf(theme, chart.color), main: inkOfChart(theme, chart).spinner };
  return { ...theme, palette: { ...theme.palette, [chart.color ?? 'primary']: role } };
}

function ChartHeader({ look, testID }: { look: ChartProps; testID: string }): React.JSX.Element | null {
  const { title, subtitle } = look;
  const theme = useUiTheme();
  if (!title && !subtitle) return null;
  return (
    <View testID={`${testID}-header`} style={{ marginBottom: theme.spacing(2) }}>
      {title ? (
        <Text role="heading" aria-level={6} testID={`${testID}-title`} style={titleStyle(theme, look)}>
          {title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text testID={`${testID}-subtitle`} style={subtitleStyle(theme, look)}>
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
  const { fontScale } = useWindowDimensions();
  const testID = resolveTestId(props, 'chart') ?? 'chart';
  const height = plotHeightPx(props.size, props.height) * fontScale;
  const surface = surfaceStyle(theme, props);
  const pulse = props.pulse ? (
    <PulseRing color={glowOf(accentOf(theme, props.color)).full} radius={theme.spacing(1)} testID={`${testID}-pulse`} {...PULSE} />
  ) : null;

  if (props.loading) {
    return (
      <View testID={`${testID}-loading`} style={[surface, styles.loading, { height }]}>
        {/* `Progress` keeps to its parent's start, so it gets a parent of its own size to be centred. */}
        <View>
          <UiThemeContext.Provider value={spinnerTheme(theme, props)}>
            <Progress variant="circular" circularSize={SPINNER_PX} color={props.color ?? 'primary'} data-testid={`${testID}-loading-spinner`} />
          </UiThemeContext.Provider>
        </View>
        {pulse}
      </View>
    );
  }

  return (
    <View testID={testID} style={[surface, { padding: theme.spacing(2) }, props.fillHeight ? styles.stretch : null, props.style]}>
      <ChartHeader look={props} testID={testID} />
      <ChartBox chart={props} height={height} testID={testID} />
      {pulse}
    </View>
  );
}

/** Loading, it draws a spinner in place of the plot, and with no rows no point: there is nothing to press. */
(Chart as NoPressRuled<ChartProps>).takesNoPressWith = ({ data, loading, onClick }) => Boolean(onClick && (loading || !data?.length));
(Chart as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  loading: { justifyContent: 'center', alignItems: 'center' },
  stretch: { height: '100%' },
  fill: { flex: 1, minHeight: 0 },
});
