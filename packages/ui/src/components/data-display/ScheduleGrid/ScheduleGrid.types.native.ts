import type { ScheduleGridLabels } from './schedule-grid-words.native';
import type { ScheduleGridProps as ScheduleGridSharedProps } from './ScheduleGrid.types';
import type { TouchDrag } from '../../../platform/touch-drag';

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
 * The native `ScheduleGrid`: the web's props without `stickyTop` (there is no
 * page scroll to pin the header to), and two more of its own.
 */
export interface ScheduleGridProps extends Omit<ScheduleGridSharedProps, 'stickyTop' | 'labels'> {
  /**
   * Whether a finger drags, after a long press: a "+" along its row to create,
   * a block to move it, its edge to copy it. `'wide'` in a window of 600 or
   * more, `'always'` at every width. Default `false`: a finger scrolls and taps,
   * and a screen reader's actions move and copy.
   */
  touchDrag?: TouchDrag;
  /** The web's words, and the names of the screen reader's actions. Default: the English pack. */
  labels?: Partial<ScheduleGridLabels>;
  testID?: string;
  'data-testid'?: string;
}
