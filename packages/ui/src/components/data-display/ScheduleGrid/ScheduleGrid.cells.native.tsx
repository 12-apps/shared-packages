import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ScheduleGridLabels } from './ScheduleGrid.labels';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import {
  blockBoxStyle,
  blockedLabelStyle,
  blockReach,
  blockTextStyle,
  cellStyle,
  focusRingStyle,
  selectedRingStyle,
  type GridLook,
} from './ScheduleGrid.styles.native';
import type { ScheduleBlockBreak, ScheduleGridBlock, ScheduleGridCell, ScheduleGridColumn, ScheduleGridRow } from './ScheduleGrid.types';
import { isOpen } from './schedule-grid-model';
import { breakInside, titleOf } from './schedule-grid-text';
import { nativeBlockPaint } from './block-paint.native';
import { ScheduleHatch } from './ScheduleHatch.native';
import addGlyph from '../../../icons/glyphs/Add';
import { Icon } from '../../../icons/Icon.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webData } from '../../../platform/web-data';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/** What every cell of one grid shares. */
export interface CellContext {
  look: GridLook;
  labels: ScheduleGridLabels;
  /** The host takes a create: an open cell shows its "+". */
  canCreate: boolean;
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

/** While a finger is on a block: it has no hover to answer with. */
const PRESSED_OPACITY = 0.7;

/** The block's break: the page's own ground, hatched, across its height and under its words. */
function BreakBand({ span, look, testId }: { span: ScheduleBlockBreak; look: GridLook; testId: string }): React.JSX.Element | null {
  const inside = breakInside(span);
  if (!inside) return null;
  const { action, background } = look.theme.palette;
  const { ink, gap } = M.breakStripe;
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
        overflow: 'hidden',
      }}
    >
      <ScheduleHatch
        ground={background.default}
        stripes={[
          { color: action.disabled, width: look.scale(ink) },
          { color: background.default, width: look.scale(gap) },
        ]}
      />
    </View>
  );
}

interface BlockProps {
  block: ScheduleGridBlock;
  /** Whose block it is, and when: a device has no table to read them from. */
  place: string;
  first: boolean;
  last: boolean;
  context: CellContext;
}

function Block({ block, place, first, last, context }: BlockProps): React.JSX.Element {
  const { look, onBlockClick, testId } = context;
  const { focused, handlers } = useFocusRing();
  const paint = nativeBlockPaint(look.theme, block.tone);
  return (
    <Pressable
      {...handlers}
      {...webData({ tone: block.tone })}
      role="button"
      aria-label={`${place}, ${titleOf(block)}`}
      aria-current={block.selected ? 'true' : undefined}
      // `aria-current` is the browser's; a device says "selected" from this one.
      accessibilityState={{ selected: Boolean(block.selected) }}
      testID={`${testId}-block-${block.id}`}
      onPress={() => onBlockClick?.(block.id)}
      hitSlop={blockReach(look, first, last)}
      style={({ pressed }) => [
        blockBoxStyle(look),
        { backgroundColor: paint.background, borderColor: paint.border, borderStyle: paint.dashed ? 'dashed' : 'solid' },
        focusRingStyle(look, focused, M.ringOffset),
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      {block.breakSpan ? <BreakBand span={block.breakSpan} look={look} testId={`${testId}-break-${block.id}`} /> : null}
      <Text {...webData({ sgLine: 'label' })} numberOfLines={1} style={blockTextStyle(look, paint.ink, 'medium')}>
        {block.label}
      </Text>
      {block.note ? <Text {...webData({ sgLine: 'note' })} style={blockTextStyle(look, paint.ink, 'normal')}>{block.note}</Text> : null}
      {block.selected ? <View style={selectedRingStyle(look)} /> : null}
    </Pressable>
  );
}

/** The empty cell's button: the whole cell, a quiet "+" in its middle. */
function PlusButton({ row, day, column, context }: CellProps): React.JSX.Element {
  const { look, labels, onCreate } = context;
  const { focused, handlers } = useFocusRing();
  const { text } = look.theme.palette;
  return (
    <Pressable
      {...handlers}
      role="button"
      aria-label={labels.createCell(row.label, column.label)}
      onPress={() => onCreate?.(row.id, [day])}
      hitSlop={look.scale(M.cellPadding)}
      style={[
        { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: look.scale(M.cellRadius - M.cellPadding) },
        focusRingStyle(look, focused, 0),
      ]}
    >
      {({ pressed }) => <Icon glyph={addGlyph} size={look.scale(M.plusIcon)} color={pressed ? text.secondary : text.disabled} />}
    </Pressable>
  );
}

/** What a cell with no blocks says: its "+", a blocked day's word, or a gone day's hidden words. */
function EmptyFill(props: CellProps): React.JSX.Element | null {
  const { cell, context } = props;
  if (context.canCreate && isOpen(cell)) return <PlusButton {...props} />;
  if (!cell.blocked || !cell.blockedLabel) return null;
  return (
    <Text aria-hidden numberOfLines={1} style={blockedLabelStyle(context.look)}>
      {cell.blockedLabel}
    </Text>
  );
}

/** One day of one row: its blocks, a "+" when it is empty, the hatch when it is blocked. */
export function GridCell(props: CellProps): React.JSX.Element {
  const { row, day, column, cell, context } = props;
  const { look, labels, testId } = context;
  const { action } = look.theme.palette;
  const blocked = Boolean(cell.blocked);
  const empty = cell.blocks.length === 0;
  // One stop for a screen reader, only where the cell is all there is to read.
  const alone = blocked && empty;
  const stripe = look.scale(M.hatch);
  return (
    <View
      role="cell"
      accessible={alone ? true : undefined}
      aria-label={alone ? (cell.blockedLabel ?? labels.blockedCell(row.label, column.label)) : undefined}
      testID={`${testId}-cell-${row.id}-${day}`}
      style={cellStyle(look, { today: Boolean(column.today), blocked, closed: Boolean(cell.closed) })}
    >
      {blocked ? (
        <ScheduleHatch stripes={[{ color: action.hover, width: stripe }, { color: action.selected, width: stripe }]} />
      ) : null}
      {cell.blocks.map((block, index) => (
        <Block
          key={block.id}
          block={block}
          place={`${row.label}, ${column.label}`}
          first={index === 0}
          last={index === cell.blocks.length - 1}
          context={context}
        />
      ))}
      {empty ? <EmptyFill {...props} /> : null}
      {cell.closed && !blocked && cell.closedLabel ? <VisuallyHidden>{cell.closedLabel}</VisuallyHidden> : null}
    </View>
  );
}
