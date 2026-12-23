/**
 * WHETHER A FINGER DRAGS A SCHEDULE. The web never drags by touch: there a
 * finger scrolls and a tap presses. An app may turn a long-press drag on, for
 * windows from {@link TOUCH_DRAG_WIDE} up (`'wide'`, a tablet) or for every one
 * (`'always'`), with the same prop on `ScheduleGrid` and on `DayRuler`.
 */
export type TouchDrag = false | 'wide' | 'always';

/** The narrowest window `'wide'` drags in, in dp. */
export const TOUCH_DRAG_WIDE = 600;

export function touchDrags(touchDrag: TouchDrag | undefined, windowWidth: number): boolean {
  return touchDrag === 'always' || (touchDrag === 'wide' && windowWidth >= TOUCH_DRAG_WIDE);
}
