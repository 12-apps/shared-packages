import * as React from 'react';
import { Animated, Pressable, Text, useWindowDimensions, View, type Insets, type ViewStyle } from 'react-native';

import { carriesLabel, fittingSize, pressReach, reachAlong, readTime, type Phase, type PhaseKey, type PlacedPhase } from './timing-diagram-model';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { tipStyle, tipTextStyle, type BarTextStyle } from './TimingDiagram.styles.native';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const describePhase = (phase: Phase): string => `${phase.label}: ${readTime(phase.value)}`;

/** The segment whose explanation is showing: the last one pressed, for as long as MUI keeps a touched tooltip. */
export function useTip(): { shown: PhaseKey | null; show: (key: PhaseKey) => void } {
  // A new object for each press, so that a second press on one bar starts its time again.
  const [tip, setTip] = React.useState<{ key: PhaseKey } | null>(null);
  React.useEffect(() => {
    if (!tip) return undefined;
    const timer = setTimeout(() => setTip(null), M.tip.staysMs);
    return () => clearTimeout(timer);
  }, [tip]);
  return { shown: tip?.key ?? null, show: (key) => setTip({ key }) };
}

/**
 * A bar's own time. Its number and its unit are two texts in a row that wraps:
 * where a bar is too narrow for "120ms" the unit goes under the number, and a
 * number still too long is written smaller. `room` is the bar's length, `null`
 * until it is known: the time is not painted at a size it may not keep.
 */
function BarTime({ value, room, style }: { value: number; room: number | null; style: BarTextStyle }): React.JSX.Element | null {
  const { fontScale } = useWindowDimensions();
  const [, amount = '', unit] = /^(.*?)(ms|s)$/.exec(readTime(value)) ?? [];
  const fontSize = room === null ? style.fontSize : fittingSize(amount, style.fontSize, room / fontScale);
  if (fontSize < M.leastTimeSize) return null;
  const fitted = { ...style, fontSize };
  return (
    <View
      testID="timing-label"
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', opacity: room === null ? 0 : 1 }}
    >
      <Text style={fitted}>{amount}</Text>
      <Text style={fitted}>{unit}</Text>
    </View>
  );
}

export interface SegmentProps {
  /** All the bars, and which of them this is: its neighbours bound its press area. */
  phases: readonly PlacedPhase[];
  index: number;
  /** The least length a bar's own box has. */
  leastSize?: number;
  /** The plot's drawn width, `null` until its first layout. Only the press area reads it. */
  plotWidth: number | null;
  /** The bar's place down its parent's box, and how high that box is: Android drops a press outside it. */
  top: number;
  barHeight: number;
  boxHeight: number;
  showLabels: boolean;
  textStyle: BarTextStyle;
  onExplain?: (key: PhaseKey) => void;
  dataSet?: Record<string, string>;
  style: Animated.WithAnimatedObject<ViewStyle>;
  children?: React.ReactNode;
}

/** What a finger may miss a bar by and still press it. */
function slopOf({ index, plotWidth, top, barHeight, boxHeight }: SegmentProps, sizes: readonly number[]): Insets {
  const across = reachAlong(sizes, index, { width: plotWidth ?? M.touchTarget, target: M.touchTarget, least: M.leastBarWidth });
  const down = pressReach(M.touchTarget - barHeight, { before: top, after: boxHeight - top - barHeight });
  return { top: down.before, bottom: down.after, left: across.before, right: across.after };
}

/** One phase's bar. With an explanation to give it is a button, named by that explanation. */
export function Segment(props: SegmentProps): React.JSX.Element | null {
  const { phases, index, leastSize = 0, plotWidth, barHeight, showLabels, textStyle, onExplain, dataSet = {}, style, children } = props;
  const sizes = phases.map(({ share }) => Math.max(leastSize, ((plotWidth ?? M.touchTarget) * share) / 100));
  const phase = phases[index];
  const size = sizes[index];
  if (!phase || size === undefined) return null;
  const shared = {
    testID: `timing-segment-${phase.key}`,
    ...webData(dataSet),
    style: [
      { height: barHeight, alignItems: 'center', justifyContent: 'center' } as const,
      // A narrow bar's press area lies over what its wide neighbour spares.
      size < M.touchTarget ? { zIndex: 1 } : null,
      style,
    ],
  };
  const content = (
    <>
      {children}
      {showLabels && carriesLabel(phase.share) ? <BarTime value={phase.value} room={plotWidth === null ? null : size} style={textStyle} /> : null}
    </>
  );
  if (!onExplain) return <Animated.View {...shared}>{content}</Animated.View>;
  return (
    <AnimatedPressable
      {...shared}
      role="button"
      aria-label={describePhase(phase)}
      hitSlop={slopOf(props, sizes)}
      onPress={() => onExplain(phase.key)}
    >
      {content}
    </AnimatedPressable>
  );
}

/**
 * The explanation over a bar. It is placed by the bar's middle alone: the free
 * room is split in that proportion, so the bubble always covers the middle and
 * never leaves the plot, whatever its text's width. `top` is the bar's.
 */
export function Tip(props: { phases: readonly PlacedPhase[]; shown: PhaseKey | null; top: (index: number) => number }): React.JSX.Element | null {
  const { phases, shown, top } = props;
  const theme = useUiTheme();
  const index = phases.findIndex(({ key }) => key === shown);
  const phase = phases[index];
  if (!phase) return null;
  const middle = (phase.start + phase.share / 2) / 100;
  return (
    <View aria-hidden style={{ pointerEvents: 'none', position: 'absolute', top: top(index), left: 0, right: 0, height: 0, zIndex: 2 }}>
      <View style={{ position: 'absolute', bottom: M.tip.distance, left: 0, right: 0, flexDirection: 'row' }}>
        <View style={{ flexGrow: middle }} />
        <View testID="timing-tooltip" style={tipStyle(theme)}>
          <Text style={tipTextStyle(theme)}>{describePhase(phase)}</Text>
        </View>
        <View style={{ flexGrow: 1 - middle }} />
      </View>
    </View>
  );
}
