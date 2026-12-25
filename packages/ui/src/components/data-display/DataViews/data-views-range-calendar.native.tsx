/**
 * The range calendar under a day filter's `De`/`Até` fields, on the native
 * renderer (the web's is `data-views-range-calendar.tsx`, FUT-4144).
 *
 * Always open under the fields, the native `Calendar` in `selectionMode="range"`:
 * the first tap starts the period, the second closes it, a second tap before
 * the first swaps them. What a tap makes of the range is the shared
 * `rangeFromCalendar`, so the two renderers cannot read a tap differently.
 */
import type * as React from 'react';
import { Pressable } from 'react-native';

import { EN_US_DATA_VIEWS_COPY } from '../../../en-US.data-display';
import type { DataViewsDayCalendarCopy } from './data-views-copy';
import { useDataViewsCopy } from './data-views-copy-context';
import { openingMonth, rangeFromCalendar, rangeOf } from './data-views-range-calendar.core';
import type { RangeValue } from './data-views-types';
import type { InlineLevel } from '../../../platform/inline-level';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { Calendar, type DateRange } from '../../form/Calendar/index.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The popover is the surface: the calendar's own padding and shadow would draw a card in a card. */
const FLAT = { padding: 0, boxShadow: 'none' } as const;

/** The target of the line's "Limpar": the shared tap floor, as the web's. */
const LINE_TARGET = TAP_FLOOR_PX;

/**
 * The line under the calendar: the next step, or the applied window with
 * "Limpar" at its end. One line whose words change; it holds the 40px target
 * only where the surface can show "Limpar" at all, so it keeps one height.
 */
function HintLine({
  text,
  isWindow,
  canClear,
  onClear,
  testId,
}: {
  text: string;
  isWindow: boolean;
  canClear: boolean;
  onClear: (() => void) | undefined;
  testId: string;
}): React.JSX.Element {
  const clear = useDataViewsCopy().filters.clear;
  return (
    <Box
      direction="row"
      align="center"
      justify="between"
      gap={2}
      mt={0.25}
      minHeight={canClear ? LINE_TARGET : undefined}
      testID={`${testId}-calendar-line`}
    >
      <Box shrink={1} minWidth={0}>
        <Text
          size={12}
          noWrap
          aria-live="polite"
          color={isWindow ? 'neutral' : 'secondary'}
          testID={`${testId}-calendar-hint`}
        >
          {text}
        </Text>
      </Box>
      {onClear ? (
        <Pressable role="button" testID={`${testId}-clear`} onPress={onClear}>
          {({ pressed }) => (
            <Box minHeight={LINE_TARGET} justify="center" px={1} radius="sm" bg={pressed ? 'hover' : 'transparent'}>
              {/* The tint ink holds 4.5:1 on the paper and on the pressed wash, by day and by night (FUT-9056). */}
              <Text size={12} weight="semibold" color="primary" ink="onTint">
                {clear}
              </Text>
            </Box>
          )}
        </Pressable>
      ) : null}
    </Box>
  );
}

/** Props of {@link DayRangeCalendar}: the web's, with `onClear` taking no keyboard flag. */
export interface DayRangeCalendarProps {
  /** The filter's own label ("Data"), which names the calendar. */
  fieldLabel: string;
  value: RangeValue;
  /** Called with the range a tap leaves; never for a typed day. */
  onChange: (range: RangeValue) => void;
  /** Months side by side: two where there is room, one with the month/year selectors where not. */
  months: 1 | 2;
  /** Changes when the range moved from OUTSIDE the calendar, so it re-opens on it; never for its own taps. */
  viewKey: string;
  testId: string;
  /** Reach over the surface's side padding (its `p={1}`), so seven 40px day columns fit a 320 phone. */
  bleed?: boolean;
  /** The applied window in words, said on the hint line with "Limpar"; set by the pill. */
  summary?: string;
  /** Empties the range: the line's "Limpar", shown while `summary` is set. */
  onClear?: () => void;
}

export function DayRangeCalendar({
  fieldLabel,
  value,
  onChange,
  months,
  viewKey,
  testId,
  bleed = false,
  summary,
  onClear,
}: DayRangeCalendarProps): React.JSX.Element {
  const copy: DataViewsDayCalendarCopy =
    useDataViewsCopy().filters.dayCalendar ?? (EN_US_DATA_VIEWS_COPY.filters.dayCalendar as DataViewsDayCalendarCopy);
  const range = rangeOf(value);
  const pick = (picked: DateRange): void => onChange(rangeFromCalendar(value, picked));
  const waitingForEnd = Boolean(range.start && !range.end);

  return (
    <Box mt={1} testID={`${testId}-calendar`}>
      {/* Only the grid bleeds: the hint line keeps the surface's padding. */}
      <Box mx={bleed ? -1 : undefined} testID={`${testId}-calendar-grid`}>
        <Calendar
          key={viewKey}
          ariaLabel={copy.label(fieldLabel)}
          style={FLAT}
          // The month takes the popover's width, so seven day columns get all of it at 320.
          fullWidth
          selectionMode="range"
          locale={copy.locale}
          labels={copy.caption}
          // Sunday first, as a pt-BR calendar reads and as the presets' "Esta semana" counts.
          firstDayOfWeek={0}
          numberOfMonths={months}
          showOutsideDays={months === 1}
          captionLayout={months > 1 ? 'arrows' : 'selectors'}
          defaultMonth={openingMonth(value, months)}
          range={range}
          // The intermediate callback does the work: the other fires only on the closing tap.
          onIntermediateRangeChange={pick}
        />
      </Box>
      <HintLine
        text={waitingForEnd ? copy.pickEnd : (summary ?? copy.pickStart)}
        isWindow={!waitingForEnd && summary !== undefined}
        canClear={onClear !== undefined}
        onClear={summary === undefined ? undefined : onClear}
        testId={testId}
      />
    </Box>
  );
}
(DayRangeCalendar as InlineLevel).inlineLevel = false;
