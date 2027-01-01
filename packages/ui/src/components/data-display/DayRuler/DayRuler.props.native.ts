import type { DayRulerLabels } from './day-ruler-words.native';
import type { DayRulerProps as DayRulerSharedProps } from './DayRuler.types';
import type { TouchDrag } from '../../../platform/touch-drag';

export type {
  DayRulerActual,
  DayRulerBlock,
  DayRulerFooterCell,
  DayRulerFooterRow,
  DayRulerRow,
  RulerHour,
} from './DayRuler.types';

/** The native `DayRuler`: the web's props, and one more of its own. */
export interface DayRulerProps extends Omit<DayRulerSharedProps, 'labels'> {
  /**
   * Whether a finger drags, after a long press: along a row's empty track to
   * create, a block to move it, its end to change it. `'wide'` in a window of
   * 600 or more, `'always'` at every width. Default `false`: a finger scrolls
   * and taps, and a screen reader's actions create, move and resize.
   */
  touchDrag?: TouchDrag;
  /** The web's words, and the names of the screen reader's actions. Default: the English pack. */
  labels?: Partial<DayRulerLabels>;
  testID?: string;
  'data-testid'?: string;
}
