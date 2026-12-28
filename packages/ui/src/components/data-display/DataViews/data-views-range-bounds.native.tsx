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
import { FormMessage } from '../../form/Form/Form.native';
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
      // The form's error message: its danger ink is lifted to AA on the night paper, where the palette's reads 3.7:1 (FUT-7935 F13).
      <Box mt={0.25} role="alert" aria-live="polite">
        <FormMessage error dataTestId={`${testId}-inverted`}>
          {copy.filters.rangeInvalid}
        </FormMessage>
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
  /** Let the day calendar reach over the surface's side padding (a phone's popover), for 40px day cells at 320. */
  calendarBleed?: boolean;
  /** Whether the day calendar is mounted (a panel kept mounted while closed passes its open state). */
  showCalendar?: boolean;
  /** A number pair splits the row equally too, as a day pair always does. */
  fillRow?: boolean;
  /** Say the applied window, and its "Limpar", on the day calendar's hint line. */
  summaryOnHint?: boolean;
}

/** The preset parts above the pair, when the field has any. */
function PresetBlock<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  testId,
}: Pick<RangeBoundsProps<T>, 'field' | 'value' | 'onChange' | 'testId'>): React.JSX.Element | null {
  const presets = presetsFor(field, useDataViewsCopy());
  if (presets.length === 0) return null;
  return (
    <Box mb={1}>
      <RangePresets presets={presets} value={value} onChange={onChange} testId={testId} />
    </Box>
  );
}

/** The `De`/`Até` pair, each box remounted on `resetKey` (an outside write). */
function BoundPair<T extends Record<string, unknown>>({
  field,
  value,
  onBound,
  resetKey,
  testId,
  fillRow,
}: {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onBound: (range: RangeValue) => void;
  resetKey: number;
  testId: string;
  fillRow: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const grow = field.kind === 'day' || fillRow;
  return (
    // Top-aligned: a refused day grows ITS field by a message line.
    <Box direction="row" align="start" gap={1.5}>
      <BoundCell grow={grow}>
        <BoundField
          key={`min-${resetKey}`}
          field={field}
          label={copy.filters.rangeStart}
          value={value.min}
          onChange={(min) => onBound({ ...value, min })}
          testId={`${testId}-min`}
          fill={fillRow}
        />
      </BoundCell>
      <BoundCell grow={grow}>
        <BoundField
          key={`max-${resetKey}`}
          field={field}
          label={copy.filters.rangeEnd}
          value={value.max}
          onChange={(max) => onBound({ ...value, max })}
          testId={`${testId}-max`}
          fill={fillRow}
        />
      </BoundCell>
    </Box>
  );
}

/** What the calendar's hint line says and clears: the applied window and "Limpar", or nothing. */
function hintLineOf<T extends Record<string, unknown>>(
  on: boolean,
  field: RangeFieldConfig<T>,
  value: RangeValue,
  onChange: (range: RangeValue) => void,
): { summary?: string; onClear?: () => void } {
  if (!on) return {};
  // "Limpar" goes straight to the host: an outside write, so the boxes and the calendar re-open on the empty range.
  return { summary: isRangeSet(value) ? rangeChipLabel(field, value) : undefined, onClear: () => onChange({}) };
}

export function RangeBounds<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  testId,
  calendarMonths = 1,
  calendarBleed = false,
  showCalendar = true,
  fillRow = false,
  summaryOnHint = false,
}: RangeBoundsProps<T>): React.JSX.Element {
  const { key, emitted } = useOutsideResetKey(value);
  // Moves the calendar to a TYPED day; a tap on the calendar moves neither.
  const [typed, setTyped] = React.useState(0);
  const typedChange = (range: RangeValue): void => {
    setTyped((n) => n + 1);
    onChange(emitted(range));
  };
  const day = field.kind === 'day';
  return (
    <Box testID={`${testId}-panel`}>
      <PresetBlock field={field} value={value} onChange={onChange} testId={testId} />
      <BoundPair field={field} value={value} onBound={typedChange} resetKey={key} testId={testId} fillRow={fillRow} />
      <RangeNote day={day} inverted={isRangeInverted(value)} testId={testId} />
      {day && showCalendar ? (
        <DayRangeCalendar
          fieldLabel={field.label}
          value={value}
          onChange={(range) => onChange(emitted(range))}
          months={calendarMonths}
          bleed={calendarBleed}
          viewKey={`${key}-${typed}`}
          testId={testId}
          {...hintLineOf(summaryOnHint, field, value, onChange)}
        />
      ) : null}
    </Box>
  );
}
(RangeBounds as InlineLevel).inlineLevel = false;
