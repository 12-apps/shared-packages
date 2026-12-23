import * as React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { statusMessage } from './DateRangePicker.range';
import type {
  DateRangeDraft,
  DateRangePickerMessages,
  DateRangeStatus,
  DayString,
} from './DateRangePicker.types.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { DayBoundInput } from '../../data-display/DataViews/data-views-day-input.native';

/** `text` once it has changed, nothing before: a live region is silent about what it opened with. */
function useChangedText(text: string): string {
  const [seen, setSeen] = React.useState({ text, changed: false });
  if (seen.text !== text) setSeen({ text, changed: true });
  return seen.changed ? seen.text : '';
}

export interface DateRangeFieldsProps {
  value: DateRangeDraft;
  status: DateRangeStatus;
  messages: DateRangePickerMessages;
  maxRangeDays: number | undefined;
  onEdit: (which: 'from' | 'to', bound: DayString | null) => void;
  /** Id of the status line, so both fields can point at it. */
  statusId: string;
  dataTestId: string;
  /** A start with no end is an answer (`openEnd`), not a half-chosen range. */
  openEnd: boolean;
  /** Beside the months the pair stacks; under them it sits side by side. */
  stacked: boolean;
  /** The picker is `disabled`: both boxes are. */
  disabled: boolean;
}

/** The two typed ends, and the one line that says what the picker currently has. */
export function DateRangeFields(props: DateRangeFieldsProps): React.JSX.Element {
  const { value, status, messages, maxRangeDays, onEdit, statusId, dataTestId, openEnd, stacked, disabled } = props;
  const theme = useUiTheme();
  // Half a range is not an error; a pair that cannot be is.
  const rejected = !status.ok && status.problem !== 'incomplete';
  const message = statusMessage(status, messages, maxRangeDays, { enabled: openEnd, draft: value });
  useAnnouncement(useChangedText(message), 'polite');

  const shared = {
    mask: messages.dayMask,
    error: rejected,
    describedBy: statusId,
    hint: rejected ? message : undefined,
    disabled,
  };
  return (
    <View style={{ gap: theme.spacing(1) }}>
      <View style={[stacked ? null : styles.row, { gap: theme.spacing(2) }]}>
        <DayBoundInput
          {...shared}
          label={messages.from}
          value={value.from ?? undefined}
          onChange={(bound) => onEdit('from', bound ?? null)}
          testId={`${dataTestId}-from`}
        />
        <DayBoundInput
          {...shared}
          label={messages.to}
          value={value.to ?? undefined}
          onChange={(bound) => onEdit('to', bound ?? null)}
          testId={`${dataTestId}-to`}
        />
      </View>
      <RNText
        nativeID={statusId}
        role="status"
        aria-live="polite"
        testID={`${dataTestId}-status`}
        style={[
          muiTypeStyle(theme, 'body2'),
          { color: rejected ? theme.palette.danger.main : theme.palette.text.secondary },
        ]}
      >
        {message}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
