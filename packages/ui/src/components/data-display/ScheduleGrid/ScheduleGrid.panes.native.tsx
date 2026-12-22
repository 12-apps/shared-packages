import * as React from 'react';
import { ScrollView, View } from 'react-native';

import {
  Corner,
  GroupTitle,
  HeaderDays,
  NameColumn,
  PersonDays,
  SkeletonLines,
  type GridDraw,
} from './ScheduleGrid.parts.native';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import { headerLineStyle, personLineStyle } from './ScheduleGrid.styles.native';
import type { ScheduleGridGroup, ScheduleGridRow } from './ScheduleGrid.types';
import { useRowHalf } from './useRowHeights.native';
import type { useScrollToDay } from './useScrollToDay.native';

/** What the grid's body shows now: its people, or the lines that stand for them while they load, or neither. */
export type GridLines = 'rows' | 'loading' | 'none';

interface PaneProps {
  draw: GridDraw;
  corner?: React.ReactNode;
  groups: readonly ScheduleGridGroup[];
  lines: GridLines;
}

/** One person in one group: the same person may be in two. */
const lineOf = (group: number, row: ScheduleGridRow): string => `row-${group}-${row.id}`;
const titleLineOf = (group: number): string => `group-${group}`;
const groupKey = (group: ScheduleGridGroup, index: number): string => `${index}-${group.title ?? ''}`;

/** The whole grid while the days fit: one line per person, nothing scrolls. */
export function FittingGrid({ draw, corner, groups, lines }: PaneProps): React.JSX.Element {
  const { look, testId } = draw;
  return (
    <>
      <View role="row" testID={`${testId}-header`} style={headerLineStyle(look)}>
        <Corner look={look} testId={testId}>
          {corner}
        </Corner>
        <HeaderDays {...draw} />
      </View>
      {lines === 'loading' ? <SkeletonLines draw={draw} part="both" /> : null}
      {lines === 'rows'
        ? groups.map((group, index) => (
            <View role="rowgroup" key={groupKey(group, index)} aria-label={group.title}>
              {group.title ? <GroupTitle title={group.title} look={look} /> : null}
              {group.rows.map((row) => (
                <View key={row.id} role="row" testID={`${testId}-row-${row.id}`} style={personLineStyle(look)}>
                  <NameColumn row={row} look={look} />
                  <PersonDays row={row} draw={draw} />
                </View>
              ))}
            </View>
          ))
        : null}
    </>
  );
}

function PinnedCorner({ draw, corner }: Pick<PaneProps, 'draw' | 'corner'>): React.JSX.Element {
  const { look, heights, testId } = draw;
  const { reach, onLayout } = useRowHalf(heights, 'header', 'name');
  return (
    <View role="row" style={[headerLineStyle(look), { minHeight: reach, alignItems: 'flex-start' }]}>
      <View onLayout={onLayout}>
        <Corner look={look} testId={testId}>
          {corner}
        </Corner>
      </View>
    </View>
  );
}

function PinnedName({ row, line, draw }: { row: ScheduleGridRow; line: string; draw: GridDraw }): React.JSX.Element {
  const { reach, onLayout } = useRowHalf(draw.heights, line, 'name');
  return (
    <View role="row" style={personLineStyle(draw.look)}>
      <NameColumn row={row} look={draw.look} reach={reach} onLayout={onLayout} />
    </View>
  );
}

/** A group's title, over the names AND the days: it stays put, so the days pass under none of it. */
function PinnedTitle({ title, line, draw, across }: { title: string; line: string; draw: GridDraw; across: number }): React.JSX.Element {
  const { onLayout } = useRowHalf(draw.heights, line, 'name');
  return (
    <View onLayout={onLayout} pointerEvents="none" style={{ width: across }}>
      <GroupTitle title={title} look={draw.look} />
    </View>
  );
}

/** One line inside the scroller, at least as tall as what is pinned beside it plus its own padding. */
function ScrolledLine({ line, draw, pad = 0, children, ...view }: {
  line: string;
  draw: GridDraw;
  pad?: number;
  children?: React.ReactNode;
} & Pick<React.ComponentProps<typeof View>, 'role' | 'aria-label' | 'testID' | 'style'>): React.JSX.Element {
  const { reach, onLayout } = useRowHalf(draw.heights, line, 'days');
  return (
    <View {...view} onLayout={onLayout} style={[view.style, { minHeight: reach === undefined ? undefined : reach + pad }]}>
      {children}
    </View>
  );
}

interface ScrollingProps extends PaneProps {
  /** The grid's own width: a group's title crosses the whole of it. */
  across: number;
  scroll: ReturnType<typeof useScrollToDay>;
}

/**
 * The grid while the days do not fit: the names stand still beside ONE
 * sideways scroller that holds the days' headers, rows and totals, so nothing
 * has to be moved to keep pace with a finger. Each line's two halves agree on a
 * height (`useRowHalf`): a long name can be the taller one, or its blocks.
 */
export function ScrollingGrid({ draw, corner, groups, lines, across, scroll }: ScrollingProps): React.JSX.Element {
  const { look, testId } = draw;
  const rows = lines === 'rows' ? groups : [];
  return (
    <View style={{ flexDirection: 'row', gap: look.scale(M.gap) }}>
      <View style={{ width: look.scale(look.layout.name), zIndex: 1 }}>
        <PinnedCorner draw={draw} corner={corner} />
        {lines === 'loading' ? <SkeletonLines draw={draw} part="names" /> : null}
        {rows.map((group, index) => (
          <View key={groupKey(group, index)}>
            {group.title ? <PinnedTitle title={group.title} line={titleLineOf(index)} draw={draw} across={across} /> : null}
            {group.rows.map((row) => (
              <PinnedName key={row.id} row={row} line={lineOf(index, row)} draw={draw} />
            ))}
          </View>
        ))}
      </View>
      <ScrollView
        horizontal
        ref={scroll.ref}
        onLayout={scroll.onLayout}
        onContentSizeChange={scroll.onContentSizeChange}
        directionalLockEnabled
        keyboardShouldPersistTaps="handled"
        testID={`${testId}-scroll`}
        style={{ flex: 1, minWidth: 0 }}
        contentContainerStyle={{ flexDirection: 'column' }}
      >
        <ScrolledLine line="header" draw={draw} pad={2 * look.theme.spacing(0.75)} role="row" testID={`${testId}-header`} style={headerLineStyle(look)}>
          <HeaderDays {...draw} />
        </ScrolledLine>
        {lines === 'loading' ? <SkeletonLines draw={draw} part="days" /> : null}
        {rows.map((group, index) => (
          <View role="rowgroup" key={groupKey(group, index)} aria-label={group.title}>
            {group.title ? <ScrolledLine line={titleLineOf(index)} draw={draw} /> : null}
            {group.rows.map((row) => (
              <ScrolledLine
                key={row.id}
                line={lineOf(index, row)}
                draw={draw}
                role="row"
                aria-label={row.label}
                testID={`${testId}-row-${row.id}`}
                style={personLineStyle(look)}
              >
                <PersonDays row={row} draw={draw} />
              </ScrolledLine>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
