import type { ScheduleGridProps as ScheduleGridSharedProps } from './ScheduleGrid.types';

export type {
  ScheduleBlockBreak,
  ScheduleBlockTone,
  ScheduleGridBlock,
  ScheduleGridCell,
  ScheduleGridColumn,
  ScheduleGridGroup,
  ScheduleGridRow,
} from './ScheduleGrid.types';

/**
 * The native `ScheduleGrid`: the web's props without the ones a touch screen
 * has no gesture for here (`onCopy`, `onMove`, `createPreview`: a drag) and
 * without `stickyTop` (there is no page scroll to pin the header to).
 */
export interface ScheduleGridProps extends Omit<ScheduleGridSharedProps, 'onCopy' | 'onMove' | 'createPreview' | 'stickyTop'> {
  testID?: string;
  'data-testid'?: string;
}
