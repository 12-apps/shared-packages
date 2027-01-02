import * as React from 'react';
import { Pressable, Text, View, type AccessibilityProps, type FocusEvent, type GestureResponderEvent } from 'react-native';

import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import {
  blockBoxStyle,
  blockedLabelStyle,
  blockReach,
  blockTextStyle,
  cellStyle,
  focusRingStyle,
  ghostTextStyle,
  gripBarStyle,
  gripReachStyle,
  gripStyle,
  selectedRingStyle,
  type GridLook,
} from './ScheduleGrid.styles.native';
import type { ScheduleBlockBreak, ScheduleGridCell, ScheduleGridColumn, ScheduleGridRow } from './ScheduleGrid.types';
import { copyDrag, createDrag, ghostOf, isOver, moveDrag, shortcutsOf, type CellAbilities } from './schedule-grid-drag';
import { isOpen } from './schedule-grid-model';
import { breakInside, titleOf } from './schedule-grid-text';
import type { ScheduleGridLabels } from './schedule-grid-words.native';
import type { GridPlace } from './ScheduleGrid.keyboard';
import { nativeBlockPaint } from './block-paint.native';
import { blockGround, type BlockTonePaint } from './schedule-tones.base';
import { ScheduleHatch } from './ScheduleHatch.native';
import type { GridFocus } from './useGridFocus.native';
import type { GridGestures } from './useGridGestures.native';
import addGlyph from '../../../icons/glyphs/Add';
import { Icon } from '../../../icons/Icon.native';
import { showsFocusRing, useFocusRing } from '../../../platform/focus-ring.native';
import { markOnPage, readsOnHatch } from '../../../tokens/mark-on-page';
import { webData } from '../../../platform/web-data';
import { webKeyDownCapture, type WebKeyEvent } from '../../../platform/web-keys';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/** What every cell of one grid shares. */
export interface CellContext {
  look: GridLook;
  labels: ScheduleGridLabels;
  can: CellAbilities;
  gestures: GridGestures;
  /** A block's edges can be taken to copy it: not in a phone-sized pane, as on the web. */
  grips: boolean;
  focus: GridFocus;
  /** Scrolls the days until this one is whole. */
  bringOut: (day: number) => void;
  /** One day back or on, said aloud: what a key does in a browser. */
  step: (place: GridPlace, gesture: 'copy' | 'move', days: -1 | 1) => void;
  /** Lets go of what a finger holds, and says so. */
  cancelDrag: () => void;
  createPreview?: (rowId: string) => string;
  onCreate?: (rowId: string, days: number[]) => void;
  onBlockClick?: (blockId: string) => void;
  testId: string;
}

interface CellProps {
  row: ScheduleGridRow;
  day: number;
  column: ScheduleGridColumn;
  cell: ScheduleGridCell;
  context: CellContext;
}

/**
 * The ring a cell's button shows, and its day out from past the days' edge while it shows one.
 * A button a mouse focused shows it from the first key on, as the browser's `:focus-visible` does.
 */
function useCellFocus(day: number, { bringOut }: CellContext): ReturnType<typeof useFocusRing> {
  const { focused, handlers } = useFocusRing();
  const lookAgain = (event: WebKeyEvent): void => handlers.onFocus(event as unknown as FocusEvent);
  return {
    focused,
    handlers: {
      ...handlers,
      ...webKeyDownCapture(lookAgain),
      // The Escape that ends a drag stops at the window: only its release reaches the button.
      ...{ onKeyUp: lookAgain },
      onFocus: (event) => {
        handlers.onFocus(event);
        if (showsFocusRing(event)) bringOut(day);
      },
    },
  };
}

/** While a finger is on a block: it has no hover to answer with. */
const PRESSED_OPACITY = 0.7;

/** What a hatch is kept to: the whole band, or its top and bottom padding. */
const WHOLE_BAND = [{ top: 0, bottom: 0 }] as const;
const paddingStrips = (height: number) => [{ top: 0, height }, { bottom: 0, height }] as const;

/**
 * The block's break: the page's own ground, hatched, across its height and under its words. Where the hatch would
 * leave the words under the declared `text` and lower than the block's own fill does, only the block's top and bottom
 * padding are hatched, and the words lie on that fill (FUT-8238).
 */
function BreakBand({ span, paint, look, testId }: { span: ScheduleBlockBreak; paint: BlockTonePaint; look: GridLook; testId: string }): React.JSX.Element | null {
  const inside = breakInside(span);
  if (!inside) return null;
  const { background } = look.theme.palette;
  const stripe = M.breakStripe;
  const strips = readsOnHatch(look.theme, paint.ink, blockGround(look.theme, paint.background)) ? WHOLE_BAND : paddingStrips(look.scale(M.blockPadding.y));
  return (
    <View
      aria-hidden
      testID={testId}
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        top: 0,
        bottom: 0,
        left: `${inside.start * 100}%`,
        width: `${(inside.end - inside.start) * 100}%`,
      }}
    >
      {strips.map((strip, index) => (
        <View key={index} style={{ position: 'absolute', left: 0, right: 0, overflow: 'hidden', ...strip }}>
          <ScheduleHatch
            ground={background.default}
            stripes={[
              { color: markOnPage(look.theme), width: look.scale(stripe.ink) },
              { color: background.default, width: look.scale(stripe.gap) },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

/** Both of a block's edges, under a finger or a mouse. They take no room from the hours. */
function Grips({ block, row, day, ink, context }: GridPlace & { ink: string; context: CellContext }): React.JSX.Element {
  const { look, gestures, testId } = context;
  const copy = copyDrag(block.id, row.id, day, block.label);
  return (
    <>
      {(['l', 'r'] as const).map((side) => (
        <View key={side} aria-hidden {...gestures.byFinger(copy)} style={gripReachStyle(side)}>
          <View {...gestures.byMouse(copy)} {...webData({ sgGrip: '' })} testID={`${testId}-grip-${side}-${block.id}`} style={gripStyle(look, side)}>
            <View style={gripBarStyle(look, ink)} />
          </View>
        </View>
      ))}
    </>
  );
}

/** What a screen reader can do to a block besides opening it, by the name it hears. */
const STEPS = {
  moveBack: ['move', -1],
  moveOn: ['move', 1],
  copyBack: ['copy', -1],
  copyOn: ['copy', 1],
} as const;
type StepName = keyof typeof STEPS;
const STEP_NAMES = Object.keys(STEPS) as StepName[];

function blockActions(place: GridPlace, able: Pick<CellAbilities, 'copy' | 'move'>, context: CellContext) {
  const { labels, gestures, step, cancelDrag } = context;
  const names: (StepName | 'cancelDrag')[] = gestures.touch.held ? ['cancelDrag'] : STEP_NAMES.filter((name) => able[STEPS[name][0]]);
  if (names.length === 0) return null;
  return {
    accessibilityActions: names.map((name) => ({ name, label: labels[name] })),
    onAccessibilityAction: ({ nativeEvent }: { nativeEvent: { actionName: string } }): void => {
      const name = names.find((known) => known === nativeEvent.actionName);
      if (name === 'cancelDrag') cancelDrag();
      else if (name) step(place, STEPS[name][0], STEPS[name][1]);
    },
  };
}

interface BlockProps extends GridPlace {
  /** Whose block it is, and when: a device has no table to read them from. */
  where: string;
  first: boolean;
  last: boolean;
  context: CellContext;
}

function Block({ block, row, day, where, first, last, context }: BlockProps): React.JSX.Element {
  const { look, can, gestures, focus, onBlockClick, testId } = context;
  const { focused, handlers } = useCellFocus(day, context);
  const ref = React.useRef<View | null>(null);
  const arrived = React.useRef(() => focus.arrived(ref.current, { id: block.id, rowId: row.id, day }));
  React.useEffect(() => arrived.current(), []);
  const paint = nativeBlockPaint(look.theme, block.tone);
  const move = can.move && Boolean(block.movable);
  const copy = can.copy && Boolean(block.copyable);
  const middle = moveDrag(block.id, row.id, day);
  const reach = blockReach(look, first, last);
  return (
    <Pressable
      {...handlers}
      {...(move ? { ...gestures.byMouse(middle), ...gestures.byFinger(middle, reach) } : null)}
      {...blockActions({ block, row, day }, { copy, move }, context)}
      {...webData({ tone: block.tone, sgFocus: '', sgRow: row.id, sgDay: String(day), sgBlock: block.id })}
      ref={ref}
      role="button"
      aria-label={`${where}, ${titleOf(block)}`}
      {...{ 'aria-keyshortcuts': shortcutsOf(move, copy) }}
      aria-current={block.selected ? 'true' : undefined}
      // `aria-current` is the browser's; a device says "selected" from this one.
      accessibilityState={{ selected: Boolean(block.selected) }}
      testID={`${testId}-block-${block.id}`}
      onPress={() => {
        if (!gestures.takeClick()) onBlockClick?.(block.id);
      }}
      hitSlop={reach}
      style={({ pressed }) => [
        blockBoxStyle(look, move),
        { backgroundColor: paint.background, borderColor: paint.border, borderStyle: paint.dashed ? 'dashed' : 'solid' },
        focusRingStyle(look, focused, M.ringOffset),
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      {block.breakSpan ? <BreakBand span={block.breakSpan} paint={paint} look={look} testId={`${testId}-break-${block.id}`} /> : null}
      <Text {...webData({ sgLine: 'label' })} numberOfLines={1} style={blockTextStyle(look, paint.ink, 'medium')}>
        {block.label}
      </Text>
      {block.note ? <Text {...webData({ sgLine: 'note' })} style={blockTextStyle(look, paint.ink, 'normal')}>{block.note}</Text> : null}
      {block.selected ? <View style={selectedRingStyle(look)} /> : null}
      {copy && context.grips ? <Grips block={block} row={row} day={day} ink={paint.ink} context={context} /> : null}
    </Pressable>
  );
}

function Ghost({ text, look }: { text: string; look: GridLook }): React.JSX.Element {
  return (
    <Text aria-hidden numberOfLines={1} style={ghostTextStyle(look)}>
      {text}
    </Text>
  );
}

interface FillProps extends CellProps {
  /** The hours a create or copy will put here. */
  ghost: string | null;
}

/** The empty cell's button: the whole cell, a quiet "+" in its middle. It stays while a drag shows its hours in it. */
function PlusButton({ row, day, column, context, ghost }: FillProps): React.JSX.Element {
  const { look, labels, gestures, focus, onCreate } = context;
  const { focused, handlers } = useCellFocus(day, context);
  const { text } = look.theme.palette;
  const middle = ghost === null ? 'center' : 'flex-start';
  const drag = createDrag(row.id, day);
  return (
    <Pressable
      {...handlers}
      {...gestures.byMouse(drag)}
      {...gestures.byFinger(drag)}
      {...webData({ sgFocus: '', sgRow: row.id, sgDay: String(day) })}
      role="button"
      aria-label={labels.createCell(row.label, column.label)}
      onPress={(event: GestureResponderEvent) => {
        if (gestures.takeClick()) return;
        focus.created(event, row.id, day);
        onCreate?.(row.id, [day]);
      }}
      hitSlop={look.scale(M.cellPadding)}
      style={[
        { flex: 1, alignItems: middle, justifyContent: middle, borderRadius: look.scale(M.cellRadius - M.cellPadding) },
        focusRingStyle(look, focused, 0),
      ]}
    >
      {({ pressed }) =>
        ghost === null ? (
          <Icon
            glyph={addGlyph}
            size={look.scale(M.plusIcon)}
            color={pressed ? text.secondary : text.disabled}
            // A mouse's press swaps it for the hours: were it the press's target, the browser would drop the click.
            style={{ pointerEvents: 'none' }}
          />
        ) : (
          <Ghost text={ghost} look={look} />
        )
      }
    </Pressable>
  );
}

/** What a cell with no blocks says: its "+", a drag's hours, a blocked day's word, or a gone day's hidden words. */
function EmptyFill(props: FillProps): React.JSX.Element | null {
  const { cell, context, ghost } = props;
  if (context.can.create && isOpen(cell)) return <PlusButton {...props} />;
  if (ghost !== null) return <Ghost text={ghost} look={context.look} />;
  if (!cell.blocked || !cell.blockedLabel) return null;
  return (
    <Text aria-hidden numberOfLines={1} style={blockedLabelStyle(context.look)}>
      {cell.blockedLabel}
    </Text>
  );
}

/** What the drag does to one cell: the hours it will take, and whether it is lit. */
function dragIn({ row, day, cell, context }: CellProps): { ghost: string | null; over: boolean } {
  const { drag, touch } = context.gestures;
  const place = { drag, rowId: row.id, day, cell };
  // A finger that holds a block and has not moved: its own cell says it was taken.
  const holding = touch.held && drag !== null && drag.mode !== 'create' && !drag.moved && drag.rowId === row.id && drag.day === day;
  return { ghost: ghostOf(place, context.createPreview), over: holding || isOver(place) };
}

/** A blocked day with nothing in it is one stop for a screen reader: the cell is all there is to read there. */
function stopOf({ row, column, cell, context }: CellProps): AccessibilityProps & { 'aria-label'?: string } {
  if (!cell.blocked || cell.blocks.length > 0) return {};
  return { accessible: true, 'aria-label': cell.blockedLabel ?? context.labels.blockedCell(row.label, column.label) };
}

/** One day of one row: its blocks, a "+" when it is empty, the hatch when it is blocked. */
export function GridCell(props: CellProps): React.JSX.Element {
  const { row, day, column, cell, context } = props;
  const { look, testId } = context;
  const { action } = look.theme.palette;
  const blocked = Boolean(cell.blocked);
  const empty = cell.blocks.length === 0;
  const stripe = look.scale(M.hatch);
  const { ghost, over } = dragIn(props);
  const open = context.can.create && isOpen(cell);
  return (
    <View
      {...webData({ sgCell: '', sgRow: row.id, sgDay: String(day) })}
      role="cell"
      {...stopOf(props)}
      testID={`${testId}-cell-${row.id}-${day}`}
      style={cellStyle(look, { today: Boolean(column.today), blocked, closed: Boolean(cell.closed), target: ghost !== null, over, open })}
    >
      {blocked ? (
        <ScheduleHatch stripes={[{ color: action.hover, width: stripe }, { color: action.selected, width: stripe }]} />
      ) : null}
      {cell.blocks.map((block, index) => (
        <Block
          key={block.id}
          block={block}
          row={row}
          day={day}
          where={`${row.label}, ${column.label}`}
          first={index === 0}
          last={index === cell.blocks.length - 1}
          context={context}
        />
      ))}
      {empty ? <EmptyFill {...props} ghost={ghost} /> : null}
      {cell.closed && !blocked && cell.closedLabel ? <VisuallyHidden>{cell.closedLabel}</VisuallyHidden> : null}
    </View>
  );
}
