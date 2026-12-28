import * as React from 'react';
import { Platform, ScrollView, View } from 'react-native';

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
import { webData } from '../../../platform/web-data';

/** What the grid's body shows now: its people, or the lines that stand for them while they load, or neither. */
export type GridLines = 'rows' | 'loading' | 'none';

interface PanesProps {
  draw: GridDraw;
  corner?: React.ReactNode;
  groups: readonly ScheduleGridGroup[];
  lines: GridLines;
  /** The grid's own width: a group's title crosses the whole of it. */
  across: number;
  scroll: ReturnType<typeof useScrollToDay>;
  /** On the names and the days together: what shows of the days is its part past the names. */
  frame: React.RefObject<View | null>;
}

/** One person in one group: the same person may be in two. */
const lineOf = (group: number, row: ScheduleGridRow): string => `row-${group}-${row.id}`;
const titleLineOf = (group: number): string => `group-${group}`;
const groupKey = (group: ScheduleGridGroup, index: number): string => `${index}-${group.title ?? ''}`;

function PinnedCorner({ draw, corner }: Pick<PanesProps, 'draw' | 'corner'>): React.JSX.Element {
  const { look, heights, testId } = draw;
  const { reach, measureProps } = useRowHalf(heights, 'header', 'name');
  return (
    <View role="row" style={[headerLineStyle(look), { minHeight: reach }]}>
      <Corner look={look} testId={testId} measureProps={measureProps}>
        {corner}
      </Corner>
    </View>
  );
}

function PinnedName({ row, line, draw }: { row: ScheduleGridRow; line: string; draw: GridDraw }): React.JSX.Element {
  const { reach, measureProps } = useRowHalf(draw.heights, line, 'name');
  return (
    <View role="row" style={personLineStyle(draw.look)}>
      <NameColumn row={row} look={draw.look} reach={reach} measureProps={measureProps} />
    </View>
  );
}

/** A group's title, over the names AND the days: it stays put, so the days pass under none of it. */
function PinnedTitle({ title, line, draw, across }: { title: string; line: string; draw: GridDraw; across: number }): React.JSX.Element {
  const { measureProps } = useRowHalf(draw.heights, line, 'name');
  return (
    <View {...measureProps} style={{ width: across, pointerEvents: 'none' }}>
      <GroupTitle title={title} look={draw.look} />
    </View>
  );
}

/** A person's line of days: a finger that drags finds its cell by where this line is. */
function PersonLine({ row, line, draw }: { row: ScheduleGridRow; line: string; draw: GridDraw }): React.JSX.Element {
  const { look, places, testId } = draw;
  const { reach, measureProps } = useRowHalf(draw.heights, line, 'days');
  const { ref } = measureProps;
  React.useEffect(() => places.add(ref, row.id), [places, ref, row.id]);
  return (
    <View {...measureProps} role="row" aria-label={row.label} testID={`${testId}-row-${row.id}`} style={[personLineStyle(look), { minHeight: reach }]}>
      <PersonDays row={row} draw={draw} />
    </View>
  );
}

/** One line inside the scroller, at least as tall as what is pinned beside it plus its own padding. */
function ScrolledLine({ line, draw, pad = 0, children, ...view }: {
  line: string;
  draw: GridDraw;
  pad?: number;
  children?: React.ReactNode;
} & Pick<React.ComponentProps<typeof View>, 'role' | 'testID' | 'style'>): React.JSX.Element {
  const { reach, measureProps } = useRowHalf(draw.heights, line, 'days');
  return (
    <View {...view} {...measureProps} style={[view.style, { minHeight: reach === undefined ? undefined : reach + pad }]}>
      {children}
    </View>
  );
}

/**
 * The names stand still beside ONE sideways scroller that holds the days'
 * headers, rows and totals, so nothing has to be moved to keep pace with a
 * finger. Each line's two halves agree on a height (`useRowHalf`): a long name
 * can be the taller one, or its blocks. While the days fit, the same two panes
 * have nowhere to scroll, so a turned device keeps what is focused, pressed and scrolled.
 */
export function GridPanes({ draw, corner, groups, lines, across, scroll, frame }: PanesProps): React.JSX.Element {
  const { look, testId } = draw;
  const { scrolls, name } = look.layout;
  const rows = lines === 'rows' ? groups : [];
  return (
    <View ref={frame} style={{ flexDirection: 'row', gap: look.scale(M.gap) }}>
      <View style={{ width: look.scale(name), zIndex: 1 }}>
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
        {...webData({ sgScroll: '' })}
        horizontal
        // react-native-web takes every touch from a scroller that is off, so a finger here would not scroll the page.
        scrollEnabled={(scrolls || Platform.OS === 'web') && !draw.context.gestures.touch.held}
        ref={scroll.ref}
        onLayout={scroll.onLayout}
        onScroll={scroll.onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={scroll.onContentSizeChange}
        directionalLockEnabled
        keyboardShouldPersistTaps="handled"
        testID={`${testId}-scroll`}
        style={{ flex: 1, minWidth: 0 }}
        contentContainerStyle={{ flexDirection: 'column', width: scrolls ? undefined : '100%' }}
      >
        <ScrolledLine line="header" draw={draw} pad={2 * look.theme.spacing(0.75)} role="row" testID={`${testId}-header`} style={headerLineStyle(look)}>
          <HeaderDays {...draw} />
        </ScrolledLine>
        {lines === 'loading' ? <SkeletonLines draw={draw} part="days" /> : null}
        {rows.map((group, index) => (
          <View role="rowgroup" key={groupKey(group, index)} aria-label={group.title}>
            {group.title ? <ScrolledLine line={titleLineOf(index)} draw={draw} /> : null}
            {group.rows.map((row) => (
              <PersonLine key={row.id} row={row} line={lineOf(index, row)} draw={draw} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
