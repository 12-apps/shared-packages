import type { FC } from 'react';
import React from 'react';

import { bandFor } from './Calendar.band';
import { isSameDay } from './Calendar.dates';
import { buildDayArgs } from './Calendar.selection';
import type { DayCellContext, MonthMatrixDay } from './Calendar.types';
import { CalendarDay } from './CalendarDay';

export const CalendarDayCell: FC<DayCellContext & { day: MonthMatrixDay }> = ({
  day,
  focusedDate,
  showOutsideDays,
  todayIndicator,
  fullWidth,
  locked,
  renderDay,
  dayClassName,
  onSelect,
  onHover,
  onHoverEnd,
  locale,
  ...context
}) => {
  const args = buildDayArgs({ day, ...context });

  if (renderDay) return <>{renderDay(args)}</>;

  return (
    <CalendarDay
      day={args}
      locale={locale}
      band={bandFor({ args, ...context })}
      focused={isSameDay(args.date, focusedDate)}
      showOutsideDays={showOutsideDays}
      todayRing={todayIndicator === 'ring'}
      fullWidth={fullWidth}
      locked={locked}
      dayClassName={dayClassName}
      onSelect={onSelect}
      onHover={onHover}
      onHoverEnd={onHoverEnd}
    />
  );
};
