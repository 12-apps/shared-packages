import * as React from 'react';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';

import { toLocalDay } from './DateRangePicker.dates';
import { useDateRangePicker } from './DateRangePicker.hooks';
import {
  FLAT_CALENDAR,
  fieldsColumn,
  fieldsDivider,
  inPageRoot,
  monthsFrame,
  monthsRoom,
  pickerBody,
  popoverRoot,
  quickColumnWidth,
  quickDivider,
} from './DateRangePicker.look.native';
import { chooseLayout, type FieldsPlacement } from './DateRangePicker.metrics';
import { DEFAULT_QUICK_RANGES } from './DateRangePicker.quick';
import type { DateRangePickerProps, DateRangePickerState } from './DateRangePicker.types.native';
import { DateRangeFields } from './DateRangePickerFields.native';
import { DateRangeQuickList } from './DateRangePickerQuickList.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { inText } from '../../typography/Text/in-text.native';
import { Calendar } from '../Calendar/Calendar.native';

/** What `Calendar` shows in range mode when nobody says how many. */
const DEFAULT_MONTHS = 2;

/** Every day, for a picker that is `disabled`. */
const EVERY_DAY = (): boolean => true;

/** What every part of the picker is drawn from. */
interface PickerView {
  props: DateRangePickerProps;
  picker: DateRangePickerState;
  testId: string;
  /** Under `md`: the phone layout, the quick ranges over the months. */
  narrow: boolean;
  months: number;
  fill: boolean;
}

/**
 * The picker's own row, for the in-page layout only. Read off the view before
 * the first paint, so no frame shows the layout of a width nobody had read yet,
 * and kept by `onLayout` after it.
 */
function useRowWidth(): { ref: React.RefObject<View | null>; row: number | null; onLayout: ViewProps['onLayout'] } {
  const ref = React.useRef<View>(null);
  const [row, setRow] = React.useState<number | null>(null);
  const read = React.useCallback((width: number | undefined) => {
    if (width) setRow(Math.round(width));
  }, []);
  React.useLayoutEffect(() => {
    read((ref.current as { offsetWidth?: number } | null)?.offsetWidth);
  }, [read]);
  const onLayout = (event: LayoutChangeEvent): void => read(event.nativeEvent.layout.width);
  return { ref, row, onLayout };
}

/** The grid, in range mode: the native `Calendar`, never a second one. */
function RangeCalendar({ view }: { view: PickerView }): React.JSX.Element {
  const { props, picker, months, narrow, fill } = view;
  const theme = useUiTheme();
  const { value } = props;
  return (
    <View style={monthsRoom(theme, { narrow, fill, months })}>
      <Calendar
        key={picker.viewNonce}
        ariaLabel={picker.copy.calendarLabel}
        style={FLAT_CALENDAR}
        selectionMode="range"
        locale={props.locale ?? 'en-US'}
        firstDayOfWeek={props.weekStartsOn ?? 0}
        numberOfMonths={months}
        range={{ start: toLocalDay(value.from), end: toLocalDay(value.to) }}
        // Every tap reaches this one, the first of a range and the one that ends it.
        onIntermediateRangeChange={picker.pickOnCalendar}
        maxRangeLength={props.maxRangeDays}
        labels={props.calendarLabels}
        showOutsideDays={props.showOutsideDays}
        todayIndicator={props.todayIndicator}
        allowSameDayRange={props.allowSameDayRange}
        fullWidth={fill}
        {...(props.disabled === true ? { isDateDisabled: EVERY_DAY, navigationDisabled: true } : {})}
      />
    </View>
  );
}

/** The quick ranges, inside the rule that separates them from the grid. */
function QuickColumn({ view }: { view: PickerView }): React.JSX.Element {
  const { props, picker, narrow, testId } = view;
  const theme = useUiTheme();
  return (
    <View style={quickDivider(theme, narrow)}>
      <DateRangeQuickList
        options={picker.options}
        activeId={picker.activeId}
        onPick={picker.pickQuick}
        reasonFor={(option) =>
          picker.copy.overMax({ maxRangeDays: props.maxRangeDays ?? option.days, days: option.days })
        }
        label={picker.copy.quickRanges}
        dataTestId={testId}
        narrow={narrow}
      />
    </View>
  );
}

/** A disabled picker offers no quick range, and a list with none draws no column. */
const hasQuickRanges = (props: DateRangePickerProps, picker: DateRangePickerState): boolean =>
  props.disabled !== true && picker.options.length > 0;

/** The months and the quick ranges. */
function Body({ view }: { view: PickerView }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={pickerBody(theme, view.narrow)}>
      <RangeCalendar view={view} />
      {hasQuickRanges(view.props, view.picker) ? <QuickColumn view={view} /> : null}
    </View>
  );
}

/** The typed half: the consumer's own fields, or the built-in pair and its line. */
function TypedHalf({ view, placement }: { view: PickerView; placement: FieldsPlacement }): React.JSX.Element {
  const { props, picker, testId } = view;
  const disabled = props.disabled === true;
  if (props.renderFields) return <>{inText(props.renderFields({ placement, disabled }))}</>;
  return (
    <DateRangeFields
      value={props.value}
      status={picker.status}
      messages={picker.copy}
      maxRangeDays={props.maxRangeDays}
      onEdit={picker.editBound}
      statusId={picker.statusId}
      dataTestId={testId}
      openEnd={props.openEnd ?? false}
      stacked={placement === 'beside'}
      disabled={disabled}
    />
  );
}

/** A disabled picker's root is a named group that says it is off; enabled, it carries neither. */
function disabledGroup({ props, picker }: PickerView): ViewProps {
  if (props.disabled !== true) return {};
  return { role: 'group', 'aria-label': props.label ?? picker.copy.calendarLabel, 'aria-disabled': true };
}

/** The `beside` layout: the months in their own frame, the fields on the page. */
function InPageLayout({ view }: { view: PickerView }): React.JSX.Element {
  const theme = usePageTheme();
  const { props, picker, narrow } = view;
  const { ref, row, onLayout } = useRowWidth();
  // The quick ranges take their column out of the row before the months are counted.
  const quick = !narrow && hasQuickRanges(props, picker) ? quickColumnWidth(theme) : 0;
  const layout =
    row === null
      ? { months: view.months, placement: 'below' as const }
      : chooseLayout(row - quick, props.numberOfMonths ?? DEFAULT_MONTHS);
  const sideBySide = layout.placement === 'beside';
  const shown: PickerView = { ...view, months: layout.months };
  return (
    <View
      ref={ref}
      onLayout={onLayout}
      testID={view.testId}
      {...webData({ fieldsPlacement: layout.placement })}
      {...disabledGroup(view)}
      style={[inPageRoot(theme, sideBySide), props.style]}
    >
      <View
        testID={`${view.testId}-frame`}
        style={monthsFrame(theme, { placement: layout.placement, fill: view.fill, months: layout.months, row, quick })}
      >
        <OnPageTheme>
          <Body view={shown} />
        </OnPageTheme>
      </View>
      <View style={fieldsColumn(sideBySide, view.fill)}>
        <TypedHalf view={shown} placement={layout.placement} />
      </View>
    </View>
  );
}

/** The default layout: one block, the typed half under the months. */
function PopoverLayout({ view }: { view: PickerView }): React.JSX.Element {
  const theme = usePageTheme();
  const { props } = view;
  const typed = <TypedHalf view={view} placement="below" />;
  return (
    <View testID={view.testId} {...disabledGroup(view)} style={[popoverRoot(theme), props.style]}>
      <OnPageTheme>
        <Body view={view} />
        {props.renderFields ? typed : <View style={fieldsDivider(theme)}>{typed}</View>}
      </OnPageTheme>
    </View>
  );
}

/**
 * The native `DateRangePicker`: the web's three views of one range (the months,
 * the quick ranges, two typed days) over the web's own rules. Every way the
 * range moves is `useDateRangePicker`, and the numbers are
 * `DateRangePicker.metrics`; this file only lays them out. See `NATIVE-NOTES.md`.
 */
export function DateRangePicker(props: DateRangePickerProps): React.JSX.Element {
  const narrow = useBreakpointDown('md');
  const picker = useDateRangePicker({
    value: props.value,
    onChange: props.onChange,
    timeZone: props.timeZone,
    now: props.now,
    maxRangeDays: props.maxRangeDays,
    weekStartsOn: props.weekStartsOn ?? 0,
    quickRanges: props.quickRanges ?? DEFAULT_QUICK_RANGES,
    messages: props.messages,
    followValue: props.renderFields !== undefined,
  });
  const inPage = props.fieldsPlacement === 'beside';
  const view: PickerView = {
    props,
    picker,
    testId: resolveTestId(props) ?? 'date-range-picker',
    narrow,
    months: narrow ? 1 : (props.numberOfMonths ?? DEFAULT_MONTHS),
    fill: inPage && props.fullWidth === true,
  };
  return inPage ? <InPageLayout view={view} /> : <PopoverLayout view={view} />;
}

(DateRangePicker as InlineLevel).inlineLevel = ({ fieldsPlacement }) => fieldsPlacement !== 'beside';

export default DateRangePicker;
