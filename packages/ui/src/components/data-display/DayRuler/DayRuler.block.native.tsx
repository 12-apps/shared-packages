import * as React from 'react';
import { Platform, Pressable, Text, View, type AccessibilityActionInfo } from 'react-native';

import type { BlockGesture, RulerAbilities } from './DayRuler.keyboard';
import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import type { RulerContext } from './DayRuler.parts.native';
import {
  barRingStyle,
  barStyle,
  barTextStyle,
  breakClipStyle,
  breakStyle,
  endStyles,
  hitBandStyle,
  type RulerLook,
} from './DayRuler.styles.native';
import type { DayRulerBlock, DayRulerRow } from './DayRuler.types';
import type { BlockTextFit } from './day-ruler-model';
import { breakShare, PREVIEW_ID, shortcutsOf, type DrawnBar } from './day-ruler-view';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webData } from '../../../platform/web-data';
import { webKeyDownCapture } from '../../../platform/web-keys';
import { markOnPage } from '../../../tokens/mark-on-page';
import { nativeBlockPaint } from '../ScheduleGrid/block-paint.native';
import { focusRingStyle } from '../ScheduleGrid/ScheduleGrid.styles.native';
import { ScheduleHatch } from '../ScheduleGrid/ScheduleHatch.native';
import { dashedLabelGround } from '../ScheduleGrid/schedule-tones.base';

const IS_WEB = Platform.OS === 'web';

/** While a finger is on a block: it has no hover to answer with. */
const PRESSED_OPACITY = 0.7;

/** The block's break, hatched across its height and under its words. */
function BreakBand({ bar, look, testId }: { bar: DrawnBar; look: RulerLook; testId: string }): React.JSX.Element | null {
  const gap = breakShare(bar.block, bar.start, bar.end);
  if (!gap) return null;
  const { background } = look.theme.palette;
  const { ink, gap: between } = M.breakStripe;
  return (
    <View aria-hidden style={breakClipStyle(look)}>
      <View {...webData({ drBreak: '' })} testID={testId} style={breakStyle(gap)}>
        <ScheduleHatch
          ground={background.default}
          stripes={[
            { color: markOnPage(look.theme), width: look.scale(ink) },
            { color: background.default, width: look.scale(between) },
          ]}
        />
      </View>
    </View>
  );
}

/** What a screen reader can do to a block besides opening it, by the name it hears. */
const STEPS = {
  moveEarlier: ['move', -1],
  moveLater: ['move', 1],
  startEarlier: ['start', -1],
  startLater: ['start', 1],
  endEarlier: ['end', -1],
  endLater: ['end', 1],
} as const satisfies Record<string, readonly [BlockGesture, -1 | 1]>;
type StepName = keyof typeof STEPS;
const STEP_NAMES = Object.keys(STEPS) as StepName[];

function blockActions(block: DayRulerBlock, able: Pick<RulerAbilities, 'move' | 'resize'>, ctx: RulerContext) {
  const { labels, gestures, step, cancelDrag } = ctx;
  const allowed = STEP_NAMES.filter((name) => (STEPS[name][0] === 'move' ? able.move : able.resize));
  const names: (StepName | 'cancelDrag')[] = gestures.touch.held ? ['cancelDrag'] : allowed;
  if (names.length === 0) return null;
  return {
    accessibilityActions: names.map((name): AccessibilityActionInfo => ({ name, label: labels[name] })),
    onAccessibilityAction: ({ nativeEvent }: { nativeEvent: { actionName: string } }): void => {
      const name = names.find((known) => known === nativeEvent.actionName);
      if (name === 'cancelDrag') cancelDrag();
      else if (name) step(block, STEPS[name][0], STEPS[name][1]);
    },
  };
}

/**
 * All a bar says, however little of it fits: its words, the host's longer ones,
 * and on a device whose it is (a browser reads the row's list item first).
 */
function nameOf({ block, text }: DrawnBar, row: DayRulerRow): string {
  const { label, title } = block;
  const words = title && text === label ? (title.includes(label) ? title : `${label}, ${title}`) : text;
  return IS_WEB ? words : `${row.label}, ${words}`;
}

/** What a browser and a screen reader read of a bar. */
function identityOf(bar: DrawnBar, row: DayRulerRow, fit: BlockTextFit, testId: string) {
  const { id, tone, selected } = bar.block;
  return {
    ...webData({ tone, ...(fit === 'full' ? {} : { fit }) }),
    'aria-label': nameOf(bar, row),
    'aria-current': selected ? ('true' as const) : undefined,
    // `aria-current` is the browser's; a device says "selected" from this one.
    accessibilityState: { selected: Boolean(selected) },
    testID: id === PREVIEW_ID ? `${testId}-preview` : `${testId}-block-${id}`,
  };
}

/** The words a bar has room for: all, the shorter ones, or none. */
function BarWords({ bar, fit, look }: { bar: DrawnBar; fit: BlockTextFit; look: RulerLook }): React.JSX.Element | null {
  const { block, text } = bar;
  if (fit === 'none') return null;
  const { ink } = nativeBlockPaint(look.theme, block.tone, true);
  return (
    <Text
      {...webData({ drText: fit })}
      numberOfLines={1}
      style={[barTextStyle(look, ink), { backgroundColor: dashedLabelGround(look.theme, block.tone) }]}
    >
      {fit === 'full' ? text : (block.shortLabel ?? text)}
    </Text>
  );
}

interface RulerBlockProps {
  row: DayRulerRow;
  bar: DrawnBar;
  fit: BlockTextFit;
  track: React.RefObject<View | null>;
  ctx: RulerContext;
}

function Ends({ row, bar, track, ctx }: Omit<RulerBlockProps, 'fit'>): React.JSX.Element {
  const { look, gestures, testId } = ctx;
  const { block } = bar;
  return (
    <>
      {(['l', 'r'] as const).map((side) => {
        const part = side === 'l' ? 'start' : 'end';
        const { reach, handle } = endStyles(look, bar, side, gestures.touchOn);
        return (
          <View key={side} aria-hidden {...gestures.blockByFinger(row.id, block, part, track)} style={reach}>
            <View {...gestures.blockByMouse(row.id, block, part)} testID={`${testId}-handle-${side}-${block.id}`} style={handle} />
          </View>
        );
      })}
    </>
  );
}

/** One bar on a track: tap it to open it. */
export function RulerBlock({ row, bar, fit, track, ctx }: RulerBlockProps): React.JSX.Element {
  const { block, span } = bar;
  const { look, can, gestures, testId } = ctx;
  const { focused, handlers } = useFocusRing();
  const movable = can.move && Boolean(block.movable);
  const resizable = can.resize && Boolean(block.resizable);
  const paint = nativeBlockPaint(look.theme, block.tone, true);
  // A finger that holds a bar and has not moved: the ring says it was taken.
  const taken = gestures.touch.held && gestures.drag?.blockId === block.id;
  const grabbed = movable ? { ...gestures.blockByMouse(row.id, block, 'move'), ...gestures.blockByFinger(row.id, block, 'move', track) } : null;
  return (
    <Pressable
      {...handlers}
      {...grabbed}
      {...blockActions(block, { move: movable, resize: resizable }, ctx)}
      {...webKeyDownCapture((event) => ctx.onBlockKey(event, block))}
      role="button"
      {...identityOf(bar, row, fit, testId)}
      {...{ 'aria-keyshortcuts': shortcutsOf(movable, resizable) }}
      onPress={() => {
        if (!gestures.takeClick()) ctx.onBlockClick?.(block.id);
      }}
      style={({ pressed }) => [
        barStyle(look, span, movable),
        { backgroundColor: paint.background, borderColor: paint.border, borderStyle: paint.dashed ? 'dashed' : 'solid' },
        focusRingStyle(look, focused, M.ringOffset),
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <BreakBand bar={bar} look={look} testId={`${testId}-break-${block.id}`} />
      <BarWords bar={bar} fit={fit} look={look} />
      {block.selected || taken ? <View style={barRingStyle(look)} /> : null}
      <View aria-hidden style={hitBandStyle(look, bar)} />
      {resizable ? <Ends row={row} bar={bar} track={track} ctx={ctx} /> : null}
    </Pressable>
  );
}
