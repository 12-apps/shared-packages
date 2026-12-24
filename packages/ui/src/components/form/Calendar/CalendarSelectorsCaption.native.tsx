import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type TextStyle } from 'react-native';

import { TOUCH_TARGET } from './Calendar.metrics';
import type { CalendarView } from './Calendar.views';
import { MonthArrow } from './CalendarMonth.native';
import type { CalendarLabels } from '../../../copy/labels';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import type { FocusTarget } from '../../../platform/focus.native';
import type { WebKeyEvent } from '../../../platform/web-keys';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

type PickView = Exclude<CalendarView, 'days'>;

/** The button that opened each grid: where a dismissed one hands focus back. */
export type ToggleRefs = { current: Record<PickView, FocusTarget | null> };

interface SelectorButtonProps {
  view: PickView;
  testId: string;
  text: string;
  /** Every text the button can show: it is as wide as the longest, so stepping months moves nothing. */
  widest?: string[];
  ariaLabel: string;
  expanded: boolean;
  controls: string;
  toggles: ToggleRefs;
  onToggle: (view: PickView) => void;
}

function SelectorButton({
  view,
  testId,
  text,
  widest = [],
  ariaLabel,
  expanded,
  controls,
  toggles,
  onToggle,
}: SelectorButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  const { palette } = theme;
  const type: TextStyle = { ...muiTypeStyle(theme, 'body1'), fontWeight: '700', color: palette.text.primary };
  return (
    <Pressable
      ref={(node) => {
        toggles.current[view] = node;
      }}
      role="button"
      aria-label={ariaLabel}
      aria-expanded={expanded}
      {...webAria({ 'aria-controls': expanded ? controls : undefined })}
      testID={testId}
      onPress={() => onToggle(view)}
      style={({ pressed }) => [
        styles.selector,
        {
          paddingHorizontal: theme.spacing(0.5),
          borderColor: palette.divider,
          borderRadius: theme.radius.md,
        },
        pressed ? { backgroundColor: palette.action.hover } : null,
        expanded ? { backgroundColor: palette.action.selected } : null,
      ]}
    >
      <View style={styles.selectorText}>
        <RNText testID={`${testId}-text`} style={type}>
          {text}
        </RNText>
        {widest.map((name) => (
          <RNText key={name} aria-hidden style={[type, styles.sizer]}>
            {name}
          </RNText>
        ))}
      </View>
      <Icon name="ArrowDropDown" size="sm" color={palette.text.primary} />
    </Pressable>
  );
}

export interface CalendarSelectorsCaptionProps {
  monthText: string;
  /** Every month's name in the locale, which sizes the month button. */
  monthNames: string[];
  year: number;
  view: CalendarView;
  labels: CalendarLabels;
  /** The id of the pick grid each button opens. */
  monthsId: string;
  yearsId: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  toggles: ToggleRefs;
  onToggle: (view: PickView) => void;
  /** Escape on a caption control closes an open grid; with none open it is the host's. */
  onEscape: () => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

/**
 * The month button and the year button, then the month arrows, in two groups
 * that wrap rather than squeeze. Its keys are its own: the container's day keys
 * would otherwise move a day from a button. Escape is the exception while no
 * grid is open, so the sheet that holds the calendar still closes on it.
 */
export function CalendarSelectorsCaption(props: CalendarSelectorsCaptionProps): React.JSX.Element {
  const { monthText, year, view, labels, toggles, onToggle, onEscape } = props;
  const theme = useUiTheme();
  const handleKeyDown = (event: WebKeyEvent) => {
    if (event.key === 'Escape' && view === 'days') return;
    event.stopPropagation();
    if (event.key === 'Escape') onEscape();
  };

  return (
    <View
      testID="calendar-header"
      style={[styles.header, { gap: theme.spacing(1), marginBottom: theme.spacing(2) }]}
      {...webKeyDown(handleKeyDown)}
    >
      <View style={[styles.selectors, { gap: theme.spacing(0.5) }]}>
        <SelectorButton
          view="months"
          testId="calendar-month-select"
          text={monthText}
          widest={props.monthNames}
          ariaLabel={labels.chooseMonth(monthText)}
          expanded={view === 'months'}
          controls={props.monthsId}
          toggles={toggles}
          onToggle={onToggle}
        />
        <SelectorButton
          view="years"
          testId="calendar-year-select"
          text={String(year)}
          ariaLabel={labels.chooseYear(year)}
          expanded={view === 'years'}
          controls={props.yearsId}
          toggles={toggles}
          onToggle={onToggle}
        />
      </View>
      <View style={styles.arrows}>
        <MonthArrow to="previous" labels={labels} disabled={!props.canGoPrevious} onPress={props.onPreviousMonth} />
        <MonthArrow to="next" labels={labels} disabled={!props.canGoNext} onPress={props.onNextMonth} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  selectors: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1 },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minHeight: TOUCH_TARGET,
    minWidth: TOUCH_TARGET,
    borderWidth: 1,
  },
  selectorText: { flexShrink: 1 },
  // Clipped: a browser draws the button's focus ring around whatever overflows it.
  sizer: { height: 0, opacity: 0, overflow: 'hidden' },
  arrows: { flexDirection: 'row', marginStart: 'auto' },
});
