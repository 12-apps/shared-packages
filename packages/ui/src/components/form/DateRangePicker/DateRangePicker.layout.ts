/**
 * Where the typed half goes when the consumer asked for it BESIDE the months
 * (`fieldsPlacement="beside"`), and how many months fit with it.
 *
 * Decided from the PICKER's own width, never the viewport's: the same form sits
 * full width on a computer and in a 3/5 column beside a preview on the same
 * computer, and only its own box knows which. The numbers are the design px the
 * month grid is built to (`MONTH_SX` in `CalendarMonth`: 304 wide, 24 apart).
 */
import type { Theme } from '@mui/material/styles/index.js';
import { useLayoutEffect, useState, type RefObject } from 'react';

import { remPx } from '../../../tokens/relative';

import { chooseLayout, type PickerLayout } from './DateRangePicker.metrics';

export { framedMonthsWidth, type FieldsPlacement } from './DateRangePicker.metrics';

/**
 * `chooseLayout` through the theme (`remPx`), so a density that shrinks the grid
 * shrinks the thresholds with it. A picker not measured yet (no
 * `ResizeObserver`, a server render) keeps the default layout.
 */
export function besideLayout(width: number | null, requested: number, theme: Theme): PickerLayout {
  if (width === null) return { months: requested, placement: 'below' };
  return chooseLayout(width, requested, (design) => remPx(theme, design));
}

/** The element's content width, kept current; null until measured or when disabled. */
export function useMeasuredWidth(ref: RefObject<HTMLElement | null>, enabled: boolean): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || element === null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect.width;
      if (measured) setWidth(Math.round(measured));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return width;
}
