import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

import { recordedPhases, type Phase } from './timing-diagram-model';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { frameStyle, headingStyle, legendLabelStyle, phaseColor, ruledStyle, type Scale } from './TimingDiagram.styles.native';
import type { TimingDiagramProps, TimingDiagramVariant } from './TimingDiagram.types.native';
import { HorizontalView, StackedView, WaterfallView, type TimingViewProps } from './TimingDiagram.views.native';
import { webAria } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { pageAround } from '../../../tokens/page-around';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const VIEWS: Partial<Record<TimingDiagramVariant, React.FC<TimingViewProps>>> = {
  waterfall: WaterfallView,
  stacked: StackedView,
  horizontal: HorizontalView,
};

function Legend({ phases, scale }: { phases: readonly Phase[]; scale: Scale }): React.JSX.Element {
  const theme = useUiTheme();
  const swatch = scale(M.legend.swatch);
  return (
    <View
      testID="timing-legend"
      style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }, ruledStyle(theme, { above: 2, below: 2 })]}
    >
      {phases.map(({ key, label }) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(1), maxWidth: '100%' }}>
          <View
            testID={`timing-swatch-${key}`}
            style={{ width: swatch, height: swatch, borderRadius: scale(M.legend.swatchRadius), backgroundColor: phaseColor(theme, key) }}
          />
          <Text style={legendLabelStyle(theme)}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function Heading({ text }: { text: string }): React.JSX.Element {
  return (
    <Text role="heading" {...webAria({ 'aria-level': 6 })} style={headingStyle(useUiTheme())}>
      {text}
    </Text>
  );
}

/**
 * The native `TimingDiagram`: where a request's time went, in the web's three
 * layouts and to its numbers. The web explains a bar under the pointer; here a
 * press does, and each bar's accessible name says the same words.
 */
export function TimingDiagram({
  copy,
  data,
  showLabels = true,
  height = M.waterfall.plotHeight,
  animated = true,
  showTooltips = true,
  variant = 'waterfall',
  ...testIdProps
}: TimingDiagramProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const scale: Scale = (px) => px * fontScale;
  const phases = recordedPhases(data, copy);
  // A variant the caller could not have typed draws no plot, as on the web.
  const Plot = VIEWS[variant];
  const plotProps = { phases, data, copy, animated, showLabels, showTooltips, plotHeight: height, scale };
  const frame = frameStyle(theme);
  return (
    <View role="region" aria-label={copy.regionLabel} tabIndex={0} testID={resolveTestId(testIdProps)} style={frame}>
      <OnPageTheme paper={false} fill={pageAround(theme) ? String(frame.backgroundColor) : undefined}>
        <Heading text={copy.heading} />
        {Plot ? <Plot {...plotProps} /> : null}
        {showLabels ? <Legend phases={phases} scale={scale} /> : null}
      </OnPageTheme>
    </View>
  );
}

(TimingDiagram as InlineLevel).inlineLevel = false;
