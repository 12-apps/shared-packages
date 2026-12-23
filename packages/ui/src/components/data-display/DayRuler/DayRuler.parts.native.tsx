import * as React from 'react';
import { Platform, Text, useWindowDimensions, View, type FocusEvent } from 'react-native';

import { RulerBlock } from './DayRuler.block.native';
import { HourFigures, RulerLine } from './DayRuler.footer.native';
import type { BlockGesture, RulerAbilities, RulerScale } from './DayRuler.keyboard';
import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import {
  actionsStyle,
  actionTextStyle,
  actualLabelBoxStyle,
  actualLabelStyle,
  actualStyle,
  axisLabelStyle,
  axisStyle,
  barRoom,
  barTextStyle,
  cellTextStyle,
  coverageCellStyle,
  hourLinesStyle,
  hourLineStyle,
  nowStyle,
  rowStyle,
  trackStyle,
  whoLineStyle,
  whoStyle,
  type RulerLook,
} from './DayRuler.styles.native';
import type { DayRulerBlock, DayRulerRow, RulerHour } from './DayRuler.types';
import { formatHour, percentOf, textFitOf, ticksOf, type BlockTextFit } from './day-ruler-model';
import { drawnBars, hasContent, spanOf, trendWords, type DrawnBar } from './day-ruler-view';
import type { DayRulerLabels } from './day-ruler-words.native';
import type { RulerGestures } from './useRulerGestures.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';
import { useTextWidths } from '../Chart/chart-text.native';
import { focusRingStyle } from '../ScheduleGrid/ScheduleGrid.styles.native';
import { ScheduleNameCell } from '../ScheduleGrid/ScheduleNameCell.native';
import { actualBarColor } from '../ScheduleGrid/schedule-tones.base';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

const IS_WEB = Platform.OS === 'web';

/** What every row of one ruler shares. */
export interface RulerContext {
  look: RulerLook;
  scale: RulerScale;
  now?: RulerHour;
  can: RulerAbilities;
  labels: DayRulerLabels;
  gestures: RulerGestures;
  onBlockClick?: (blockId: string) => void;
  /** Creates on a row with no pointer: Enter in a browser, a screen reader's tap on a device. */
  createOn: (row: DayRulerRow) => void;
  onBlockKey: (event: WebKeyEvent, block: DayRulerBlock) => void;
  /** One snap of `gesture`, said aloud: what a key does in a browser. */
  step: (block: DayRulerBlock, gesture: BlockGesture, direction: -1 | 1) => void;
  /** Lets go of what a finger holds, and says so. */
  cancelDrag: () => void;
  testId: string;
}

/** The hour lines: every hour on a wide ruler, every tick on a narrow one. */
function HourLines({ look, scale }: { look: RulerLook; scale: RulerScale }): React.JSX.Element {
  const every = look.compact ? scale.tickHours : 1;
  const count = Math.ceil((scale.to - scale.from) / every);
  return (
    <View aria-hidden style={hourLinesStyle(look)}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={hourLineStyle(look, percentOf(scale.from + index * every, scale.from, scale.to))} />
      ))}
    </View>
  );
}

/** The real shift under the blocks, and its words at its start; on a narrow ruler they are only said. */
function Actual({ row, ctx }: { row: DayRulerRow; ctx: RulerContext }): React.JSX.Element | null {
  const { actual, actualLabel } = row;
  const { look, scale, testId } = ctx;
  if (!actual) return null;
  const span = spanOf(actual.start, actual.end, scale);
  return (
    <>
      <View testID={`${testId}-actual-${row.id}`} style={actualStyle(look, span, actualBarColor(look.theme))} />
      {actualLabel && look.compact ? <VisuallyHidden>{actualLabel}</VisuallyHidden> : null}
      {actualLabel && !look.compact ? (
        <View style={actualLabelBoxStyle(look, span.at)}>
          <Text numberOfLines={1} style={actualLabelStyle(look)}>
            {actualLabel}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** How much of each bar's words its px have room for, and the unseen texts that say so. */
function useBarFits(ctx: RulerContext): { fitOf: (bar: DrawnBar) => BlockTextFit; ruler: () => React.JSX.Element } {
  const { look } = ctx;
  const { fontScale } = useWindowDimensions();
  const { measure, ruler } = useTextWidths(barTextStyle(look, look.theme.palette.text.primary), look.theme.density.factor * fontScale * M.block.font);
  return {
    fitOf: ({ block, span, text }) => textFitOf(measure(text), measure(block.shortLabel ?? text), barRoom(look, span.share)),
    ruler,
  };
}

/** What a device's screen reader finds on an empty track: a browser's is the track itself, with the keyboard on it. */
function CreateLayer({ row, track, ctx }: { row: DayRulerRow; track: React.RefObject<View | null>; ctx: RulerContext }): React.JSX.Element {
  const label = ctx.labels.createTrack(row.label);
  return (
    <View
      {...ctx.gestures.createByFinger(row.id, track)}
      accessible
      role="button"
      aria-label={label}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'activate') ctx.createOn(row);
      }}
      testID={`${ctx.testId}-create-${row.id}`}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
    />
  );
}

/** The track as a browser's keyboard and pointers have it, while it creates. */
function useTrackInBrowser(row: DayRulerRow, track: React.RefObject<View | null>, ctx: RulerContext) {
  const { focused, handlers } = useFocusRing();
  if (!ctx.can.create || !IS_WEB) return { focused: false, props: null };
  return {
    focused,
    props: {
      ...ctx.gestures.createByMouse(row.id),
      ...ctx.gestures.createByFinger(row.id, track),
      ...webKeyDown((event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        ctx.createOn(row);
      }),
      role: 'group' as const,
      tabIndex: 0 as const,
      'aria-label': ctx.labels.createTrack(row.label),
      // A block's focus comes through here too, and it has a ring of its own.
      onFocus: (event: FocusEvent) => {
        if (event.target === event.currentTarget) handlers.onFocus(event);
      },
      onBlur: handlers.onBlur,
    },
  };
}

/** A row's track: the real shift, the now line under the blocks, and the blocks (or the one being dragged, live). */
function Track({ row, ctx }: { row: DayRulerRow; ctx: RulerContext }): React.JSX.Element {
  const { look, scale, now, can, gestures, testId } = ctx;
  const ref = React.useRef<View | null>(null);
  const browser = useTrackInBrowser(row, ref, ctx);
  const { fitOf, ruler } = useBarFits(ctx);
  const { bars, preview } = drawnBars(row, gestures.drag, scale);
  const drawn = (preview ? [...bars, preview] : bars).map((bar) => ({ bar, fit: fitOf(bar) }));
  const showNow = now !== undefined && now >= scale.from && now <= scale.to;
  return (
    <View
      {...browser.props}
      {...webData({ drTrack: '' })}
      ref={ref}
      testID={`${testId}-track-${row.id}`}
      style={[trackStyle(look, can.create), focusRingStyle(look, browser.focused, 0)]}
    >
      <HourLines look={look} scale={scale} />
      {can.create && !IS_WEB ? <CreateLayer row={row} track={ref} ctx={ctx} /> : null}
      <Actual row={row} ctx={ctx} />
      {/* Before the blocks, so it is under them and never through a label. */}
      {showNow ? <View testID={`${testId}-now`} style={nowStyle(look, percentOf(now, scale.from, scale.to))} /> : null}
      {drawn.map(({ bar, fit }) => (
        <RulerBlock key={bar.block.id} row={row} bar={bar} fit={fit} track={ref} ctx={ctx} />
      ))}
      {ruler()}
    </View>
  );
}

/** One person: the name and the row's actions, and the track beside or under them. */
export function RulerRow({ row, ctx }: { row: DayRulerRow; ctx: RulerContext }): React.JSX.Element {
  const { look, testId } = ctx;
  return (
    <View role="listitem" testID={`${testId}-row-${row.id}`} style={rowStyle(look)}>
      <View style={whoLineStyle(look)}>
        <View style={whoStyle(look)}>
          <ScheduleNameCell row={row} look={look} sizes={{ name: M.name, meta: M.meta, chipsTop: 0.75 }} />
        </View>
        {hasContent(row.actions) ? (
          <View testID={`${testId}-actions-${row.id}`} style={actionsStyle(look)}>
            {renderTextChildren(row.actions, actionTextStyle(look))}
          </View>
        ) : null}
      </View>
      <Track row={row} ctx={ctx} />
    </View>
  );
}

interface LineProps {
  look: RulerLook;
  scale: RulerScale;
  testId: string;
}

/** A count per hour above the axis. */
export function Coverage({ coverage, label, look, scale, testId }: LineProps & { coverage: readonly number[]; label?: string }): React.JSX.Element {
  const hours = scale.to - scale.from;
  const staffed = coverage.map((count) => (count > 0 ? count : null));
  return (
    <RulerLine look={look} label={label} testId={`${testId}-coverage`}>
      <HourFigures look={look} words={trendWords(staffed, { hours, from: scale.from, marked: '' })} hours={hours}>
        {(index) => {
          const count = coverage[index] ?? 0;
          return (
            <View key={index} style={coverageCellStyle(look, count)}>
              {count > 0 ? <Text style={cellTextStyle(look)}>{count}</Text> : null}
            </View>
          );
        }}
      </HourFigures>
    </RulerLine>
  );
}

/** The hour labels under the counts. */
export function Axis({ look, scale, testId }: LineProps): React.JSX.Element {
  return (
    <RulerLine look={look} hidden testId={`${testId}-axis`}>
      <View style={axisStyle(look)}>
        {ticksOf(scale.from, scale.to, scale.tickHours).map((hour) => (
          <Text key={hour} numberOfLines={1} style={axisLabelStyle(look, percentOf(hour, scale.from, scale.to))}>
            {formatHour(hour)}
          </Text>
        ))}
      </View>
    </RulerLine>
  );
}
