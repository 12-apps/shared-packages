/**
 * The `De`/`Até` pair of a range filter on the native renderer (the web's is
 * `data-views-range-bounds.tsx`): its preset parts, the line under it and,
 * for a day range, the calendar under that. Shared by the pill's popover and
 * the panel, so the two cannot drift on what a bound accepts or how it clears.
 *
 * The boxes remount when the range moves from outside them (a preset, the
 * calendar, "Limpar"): `useOutsideResetKey`, shared with the web. That is
 * what drops a half-typed draft on a clear (FUT-7814).
 */
import * as React from 'react';

import { useDataViewsCopy } from './data-views-copy-context';
import { DayBoundInput } from './data-views-day-input.native';
import { NumberBoundInput } from './data-views-number-input.native';
import { RangePresets } from './data-views-preset-chips.native';
import { DayRangeCalendar } from './data-views-range-calendar.native';
import { presetsFor } from './data-views-range-presets';
import { useOutsideResetKey } from './data-views-range-reset';
import { isRangeInverted, isRangeSet, rangeChipLabel } from './data-views-range-values';
import type { RangeFieldConfig, RangeValue } from './data-views-types';
import type { InlineLevel } from '../../../platform/inline-level';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** One end of the range: the masked day field, or the pt-BR number field. */
function BoundField<T extends Record<string, unknown>>({
  field,
  label,
  value,
  onChange,
  testId,
  fill,
}: {
  field: RangeFieldConfig<T>;
  label: string;
  value: number | string | undefined;
  onChange: (bound: number | string | undefined) => void;
  testId: string;
  fill: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  if (field.kind === 'day') {
    return (
      <DayBoundInput
        fill
        mask={copy.filters.dayMask}
        invalidMessage={copy.filters.dayInvalid}
        label={label}
        value={value == null ? undefined : String(value)}
        onChange={onChange}
        testId={testId}
      />
    );
  }
  return <NumberBoundInput fill={fill} label={label} value={value} unit={field.unit} onChange={onChange} testId={testId} />;
}

/** One box of the pair: an equal share of the row, or its own width. */
function BoundCell({ grow, children }: { grow: boolean; children: React.ReactNode }): React.JSX.Element {
  if (!grow) return <>{children}</>;
  return (
    <Box grow={1} shrink={1} basis={0} minWidth={0}>
      {children}
    </Box>
  );
}

/** The line under the pair: why an inverted window matches nothing, or that both days are in a day range. */
function RangeNote({ day, inverted, testId }: { day: boolean; inverted: boolean; testId: string }): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (inverted) {
    return (
      <Box mt={0.75}>
        <Text size={12} color="danger" role="alert" aria-live="polite" testID={`${testId}-inverted`}>
          {copy.filters.rangeInvalid}
        </Text>
      </Box>
    );
  }
  if (!day) return null;
  return (
    <Box mt={0.25}>
      <Text size={12} color="secondary" testID={`${testId}-inclusive`}>
        {copy.filters.rangeInclusiveNote}
      </Text>
    </Box>
  );
}

/** Props of {@link RangeBounds}: the web's. */
export interface RangeBoundsProps<T extends Record<string, unknown>> {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  testId: string;
  /** Months the day calendar shows side by side. */
  calendarMonths?: 1 | 2;
  /** Whether the day calendar is mounted (a panel kept mounted while closed passes its open state). */
  showCalendar?: boolean;
  /** A number pair splits the row equally too, as a day pair always does. */
  fillRow?: boolean;
  /** Say the applied window, and its "Limpar", on the day calendar's hint line. */
  summaryOnHint?: boolean;
}

export function RangeBounds<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  testId,
  calendarMonths = 1,
  showCalendar = true,
  fillRow = false,
  summaryOnHint = false,
}: RangeBoundsProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { key, emitted } = useOutsideResetKey(value);
  // Moves the calendar to a TYPED day; a tap on the calendar moves neither.
  const [typed, setTyped] = React.useState(0);
  const typedChange = (range: RangeValue): void => {
    setTyped((n) => n + 1);
    onChange(emitted(range));
  };
  // "Limpar" goes straight to the host: an outside write, so the boxes and the calendar re-open on the empty range.
  const hintLine = summaryOnHint
    ? { summary: isRangeSet(value) ? rangeChipLabel(field, value) : undefined, onClear: () => onChange({}) }
    : {};
  const day = field.kind === 'day';
  const presets = presetsFor(field, copy);
  return (
    <Box testID={`${testId}-panel`}>
      {presets.length > 0 ? (
        <Box mb={1}>
          <RangePresets presets={presets} value={value} onChange={onChange} testId={testId} />
        </Box>
      ) : null}
      {/* Top-aligned: a refused day grows ITS field by a message line. */}
      <Box direction="row" align="start" gap={1.5}>
        <BoundCell grow={day || fillRow}>
          <BoundField
            key={`min-${key}`}
            field={field}
            label={copy.filters.rangeStart}
            value={value.min}
            onChange={(min) => typedChange({ ...value, min })}
            testId={`${testId}-min`}
            fill={fillRow}
          />
        </BoundCell>
        <BoundCell grow={day || fillRow}>
          <BoundField
            key={`max-${key}`}
            field={field}
            label={copy.filters.rangeEnd}
            value={value.max}
            onChange={(max) => typedChange({ ...value, max })}
            testId={`${testId}-max`}
            fill={fillRow}
          />
        </BoundCell>
      </Box>
      <RangeNote day={day} inverted={isRangeInverted(value)} testId={testId} />
      {day && showCalendar ? (
        <DayRangeCalendar
          fieldLabel={field.label}
          value={value}
          onChange={(range) => onChange(emitted(range))}
          months={calendarMonths}
          viewKey={`${key}-${typed}`}
          testId={testId}
          {...hintLine}
        />
      ) : null}
    </Box>
  );
}
(RangeBounds as InlineLevel).inlineLevel = false;
