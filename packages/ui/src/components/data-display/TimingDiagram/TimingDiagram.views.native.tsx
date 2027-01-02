import * as React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { placePhases, readTime, type Phase, type PlacedPhase } from './timing-diagram-model';
import type { TimingData } from './TimingDiagram.base';
import { barWord } from './TimingDiagram.ink';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { Segment, Tip, useTip } from './TimingDiagram.segment.native';
import {
  axisLabelStyle,
  barShadow,
  barTextStyle,
  captionStyle,
  labelledColor,
  phaseColor,
  rowLabelStyle,
  rowValueStyle,
  ruledStyle,
  totalStyle,
  type Scale,
} from './TimingDiagram.styles.native';
import type { TimingDiagramCopy } from '../../../copy/data-display';
import { useLoopedProgress } from '../../../platform/animation';
import { useEntrance } from '../../../platform/entrance.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { glassOf, paneOf } from '../../../tokens/glass';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { WHITE } from '../../../tokens/shadow';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import { estimateText } from '../HeatMap/heat-map-measure.base';

export interface TimingViewProps {
  phases: Phase[];
  data: TimingData;
  copy: TimingDiagramCopy;
  animated: boolean;
  showLabels: boolean;
  showTooltips: boolean;
  plotHeight: number;
  scale: Scale;
}

/**
 * The least a bar is painted, over a bar whose share is thinner. The bar keeps
 * its own place and width; this grows from it towards the middle of the plot,
 * so that it moves no other bar and the last one does not leave the plot.
 */
function LeastMark({ phase, color, radius }: { phase: PlacedPhase; color: string; radius: number }): React.JSX.Element {
  const side = phase.start > 50 ? { right: 0 } : { left: 0 };
  return (
    <View
      testID={`timing-mark-${phase.key}`}
      style={[
        { position: 'absolute', top: 0, bottom: 0, width: '100%', minWidth: M.leastBarWidth, backgroundColor: color, borderRadius: radius },
        side,
      ]}
    />
  );
}

/** Each bar starts where the one before ended, a step lower, so the rows read as a timeline. */
export function WaterfallView({ phases, data, animated, showLabels, showTooltips, plotHeight, scale }: TimingViewProps): React.JSX.Element {
  const theme = useUiTheme();
  const { measureProps, width } = useMeasure();
  const { shown, show } = useTip();
  const { slide } = M.waterfall;
  const progress = useEntrance(animated, { durationMs: slide.durationMs });
  const placed = placePhases(phases, data);
  const barHeight = scale(M.waterfall.barHeight);
  const top = (index: number): number => scale(index * M.waterfall.step);
  // The axis is under the last bar, never behind it.
  const axisTop = Math.max(scale(plotHeight), placed.length > 0 ? top(placed.length - 1) + barHeight : 0);
  const boxHeight = Math.max(axisTop, scale(plotHeight + M.waterfall.axisRoom));
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [scale(slide.fromX), 0] });
  return (
    <View
      {...measureProps}
      {...webData({ variant: 'waterfall' })}
      style={{ marginTop: theme.spacing(2), minHeight: boxHeight }}
    >
      {placed.map((phase, index) => {
        const color = labelledColor(theme, phase.key);
        return (
          <Segment
            key={phase.key}
            phases={placed}
            index={index}
            plotWidth={width}
            top={top(index)}
            barHeight={barHeight}
            boxHeight={boxHeight}
            showLabels={showLabels}
            textStyle={barTextStyle(theme, M.waterfall.fontSize, '500', barWord(theme, color))}
            onExplain={showTooltips ? show : undefined}
            dataSet={{ animated: String(animated) }}
            style={{
              position: 'absolute',
              top: top(index),
              left: `${phase.start}%`,
              width: `${phase.share}%`,
              borderRadius: theme.radius.md,
              backgroundColor: color,
              ...barShadow(color, M.waterfall.shadow),
              opacity: progress,
              transform: [{ translateX }],
            }}
          >
            <LeastMark phase={phase} color={color} radius={theme.radius.md} />
          </Segment>
        );
      })}
      <View
        testID="timing-axis"
        style={[
          { flexDirection: 'row', justifyContent: 'space-between' },
          ruledStyle(theme, { above: 0, below: 1 }),
          { marginTop: axisTop },
        ]}
      >
        {[0, data.total / 2, data.total].map((mark, index) => (
          <Text key={index} style={axisLabelStyle(theme)}>
            {readTime(mark)}
          </Text>
        ))}
      </View>
      <Tip phases={placed} shown={shown} top={top} />
    </View>
  );
}

/** One bar, cut into the phases. */
export function StackedView({ phases, data, copy, animated, showLabels, showTooltips, scale }: TimingViewProps): React.JSX.Element {
  const theme = useUiTheme();
  const { measureProps, width } = useMeasure();
  const { shown, show } = useTip();
  const progress = useEntrance(animated, { durationMs: M.stacked.growMs, useNativeDriver: false });
  const placed = placePhases(phases, data);
  const height = scale(M.stacked.barHeight);
  // Room for the press area, taken back by the margin: the bar is lower than a finger.
  const room = Math.max(0, (M.touchTarget - height) / 2);
  const boxHeight = height + 2 * room;
  const { md: radius } = theme.radius;
  return (
    <View {...webData({ variant: 'stacked' })}>
      <View
        {...measureProps}
        {...webData({ animated: String(animated) })}
        testID="timing-stack"
        // Its own height: with no phase there is no segment to hold the axis off the bar.
        style={{ flexDirection: 'row', height: boxHeight, paddingVertical: room, marginVertical: -room }}
      >
        <View
          style={{ position: 'absolute', top: room, left: 0, right: 0, height, borderRadius: radius, boxShadow: ELEVATION_SHADOWS[2] }}
        />
        {placed.map((phase, index) => (
          <Segment
            key={phase.key}
            phases={placed}
            index={index}
            leastSize={M.leastBarWidth}
            plotWidth={width}
            top={room}
            barHeight={height}
            boxHeight={boxHeight}
            showLabels={showLabels}
            textStyle={barTextStyle(theme, M.stacked.fontSize, '600', barWord(theme, labelledColor(theme, phase.key)))}
            onExplain={showTooltips ? show : undefined}
            style={{
              // The wider bars give the least width up, so the stack keeps its length.
              flexShrink: 1,
              minWidth: M.leastBarWidth,
              width: animated
                ? progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${phase.share}%`] })
                : `${phase.share}%`,
              backgroundColor: labelledColor(theme, phase.key),
              // The ends are round by themselves: a clipping parent would cut the explanation too.
              ...(index === 0 ? { borderTopLeftRadius: radius, borderBottomLeftRadius: radius } : null),
              ...(index === placed.length - 1 ? { borderTopRightRadius: radius, borderBottomRightRadius: radius } : null),
            }}
          />
        ))}
        <Tip phases={placed} shown={shown} top={() => room} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing(1), marginTop: theme.spacing(1) }}>
        <Text style={captionStyle(theme)}>{readTime(0)}</Text>
        <Text style={[captionStyle(theme, 'bold'), { flexShrink: 1 }]}>{copy.total(readTime(data.total))}</Text>
      </View>
    </View>
  );
}

/** The web's travelling sheen, as a wash that comes and goes over the bar. */
function Sheen({ progress }: { progress: Animated.Value }): React.JSX.Element {
  const theme = useUiTheme();
  const opacity = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] });
  return (
    <Animated.View
      testID="timing-sheen"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: theme.radius.md, backgroundColor: glassOf(paneOf(WHITE, M.horizontal.sheen.alpha)), opacity },
      ]}
    />
  );
}

/** The width that holds the widest of these words, and at least the web's: one width for all rows. */
const columnWidth = (words: readonly string[], least: number, scale: Scale): number =>
  Math.max(scale(least), ...words.map((word) => Math.ceil(estimateText(word, scale(M.horizontal.fontSize)))));

/**
 * One row per phase. The label and value columns are as wide in every row, so
 * that every track is too, and two bars compare by their length.
 */
export function HorizontalView({ phases, data, copy, animated, scale }: TimingViewProps): React.JSX.Element {
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  const moving = animated && !reduced;
  const progress = useLoopedProgress(moving, { durationMs: M.horizontal.sheen.durationMs });
  const placed = placePhases(phases, data);
  const labelWidth = columnWidth(phases.map(({ label }) => label), M.horizontal.labelMinWidth, scale);
  const valueWidth = columnWidth(phases.map(({ value }) => readTime(value)), M.horizontal.valueMinWidth, scale);
  return (
    <View {...webData({ variant: 'horizontal' })} style={{ gap: theme.spacing(1), marginTop: theme.spacing(2) }}>
      {placed.map((phase) => {
        const color = phaseColor(theme, phase.key);
        return (
          <View
            key={phase.key}
            testID={`timing-segment-${phase.key}`}
            {...webData({ animated: String(animated) })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}
          >
            <Text style={[rowLabelStyle(theme), { flexBasis: labelWidth, maxWidth: '40%' }]}>{phase.label}</Text>
            <View testID={`timing-track-${phase.key}`} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              <View
                testID={`timing-bar-${phase.key}`}
                style={{
                  width: `${phase.share}%`,
                  minWidth: M.leastBarWidth,
                  height: scale(M.horizontal.barHeight),
                  borderRadius: theme.radius.md,
                  backgroundColor: color,
                  ...barShadow(color, M.horizontal.shadow),
                }}
              >
                {moving ? <Sheen progress={progress} /> : null}
              </View>
            </View>
            <Text testID="timing-label" style={[rowValueStyle(theme, color), { flexBasis: valueWidth }]}>
              {readTime(phase.value)}
            </Text>
          </View>
        );
      })}
      <View style={ruledStyle(theme, { above: 2, below: 2 })}>
        <Text style={totalStyle(theme)}>{copy.totalTime(readTime(data.total))}</Text>
      </View>
    </View>
  );
}
