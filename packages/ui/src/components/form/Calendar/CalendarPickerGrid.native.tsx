import * as React from 'react';
import { Pressable, ScrollView, StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';

import { endpointPaint } from './Calendar.band';
import { TOUCH_TARGET } from './Calendar.metrics';
import type { PickerOption } from './Calendar.views';
import { moveInGrid } from './Calendar.views';
import { webAria } from '../../../platform/aria';
import { focusOn, type FocusTarget } from '../../../platform/focus.native';
import type { WebKeyEvent } from '../../../platform/web-keys';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

const inkFor = (theme: UiTheme, { current, disabled }: PickerOption): string => {
  if (current) return endpointPaint(theme).contrastText;
  return disabled ? theme.palette.text.disabled : theme.palette.text.primary;
};

const fillFor = (theme: UiTheme, { current, disabled }: PickerOption, pressed: boolean): string => {
  if (current) return endpointPaint(theme).main;
  return pressed && !disabled ? theme.palette.action.hover : 'transparent';
};

interface OptionButtonProps {
  option: PickerOption;
  testId: string;
  isStop: boolean;
  setRef: (node: FocusTarget | null) => void;
  onFocus: () => void;
  onPress: () => void;
}

function OptionButton({ option, testId, isStop, setRef, onFocus, onPress }: OptionButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      ref={setRef}
      role="button"
      {...webAria({ 'aria-current': option.current ? 'true' : undefined })}
      aria-label={option.ariaLabel}
      disabled={option.disabled}
      tabIndex={isStop ? 0 : -1}
      testID={`${testId}-${option.value}`}
      onFocus={onFocus}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          borderRadius: theme.radius.md,
          borderColor: option.current ? theme.palette.primary.main : theme.palette.divider,
          backgroundColor: fillFor(theme, option, pressed),
        },
      ]}
    >
      <RNText style={[muiTypeStyle(theme, 'body1'), { color: inkFor(theme, option) }]}>{option.label}</RNText>
    </Pressable>
  );
}

/** The next option a key reaches that can take focus; null when the key is not a move or leads to none. */
const nextReachable = (key: string, from: number, columns: number, options: PickerOption[]): number | null => {
  let index = moveInGrid(key, from, columns, options.length);
  if (index === null) return null;
  // Home and End land on an edge: from a disabled edge, look back towards the middle.
  const inward: Record<string, string> = { Home: 'ArrowRight', End: 'ArrowLeft' };
  const step = inward[key] ?? key;
  while (options[index]?.disabled) {
    const next: number | null = moveInGrid(step, index, columns, options.length);
    if (next === null || next === index) return null;
    index = next;
  }
  return index;
};

const rowsOf = (options: PickerOption[], columns: number): PickerOption[][] =>
  Array.from({ length: Math.ceil(options.length / columns) }, (_, row) =>
    options.slice(row * columns, (row + 1) * columns),
  );

/** Opens on the shown month or year; on the first one that can be picked when that one cannot. */
const openingIndex = (options: PickerOption[]): number => {
  const current = options.findIndex((option) => option.current);
  if (current >= 0 && !options[current]?.disabled) return current;
  return Math.max(options.findIndex((option) => !option.disabled), 0);
};

interface OptionRowProps {
  row: PickerOption[];
  /** Where the row starts in the whole list. */
  start: number;
  columns: number;
  testId: string;
  /** A grid that does not scroll shares its height between its rows. */
  stretch: boolean;
  active: number;
  buttons: { current: Array<FocusTarget | null> };
  onActive: (index: number) => void;
  onPick: (value: number) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}

function OptionRow({
  row,
  start,
  columns,
  testId,
  stretch,
  active,
  buttons,
  onActive,
  onPick,
  onLayout,
}: OptionRowProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.row, { gap: theme.spacing(1) }, stretch ? styles.stretch : null]} onLayout={onLayout}>
      {row.map((option, column) => {
        const index = start + column;
        return (
          <OptionButton
            key={option.value}
            option={option}
            testId={testId}
            isStop={index === active}
            setRef={(node) => {
              buttons.current[index] = node;
            }}
            onFocus={() => onActive(index)}
            onPress={() => onPick(option.value)}
          />
        );
      })}
      {/* A short last row keeps its columns. */}
      {Array.from({ length: columns - row.length }, (_, blank) => (
        <View key={`blank-${blank}`} style={styles.blank} />
      ))}
    </View>
  );
}

export interface CalendarPickerGridProps {
  id: string;
  ariaLabel: string;
  columns: number;
  options: PickerOption[];
  testId: string;
  scrollable?: boolean;
  onPick: (value: number) => void;
  onDismiss: () => void;
}

/**
 * The month or year grid that stands in for the days. With a keyboard it is one
 * tab stop: arrows, Home and End move it, Enter and Space pick, Escape goes
 * back to the days unchanged. A long list opens scrolled to the shown year.
 */
export function CalendarPickerGrid({
  id,
  ariaLabel,
  columns,
  options,
  testId,
  scrollable = false,
  onPick,
  onDismiss,
}: CalendarPickerGridProps): React.JSX.Element {
  const theme = useUiTheme();
  const [active, setActive] = React.useState(() => openingIndex(options));
  const buttons = React.useRef<Array<FocusTarget | null>>([]);
  const scroll = React.useRef<ScrollView>(null);
  const openingRow = React.useRef(Math.floor(active / columns)).current;

  React.useEffect(() => {
    focusOn(buttons.current[active]);
  }, [active]);

  const handleKeyDown = (event: WebKeyEvent) => {
    // The calendar's own day keys must not move a day nobody can see.
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onDismiss();
      return;
    }
    if (moveInGrid(event.key, active, columns, options.length) === null) return;
    event.preventDefault();
    const next = nextReachable(event.key, active, columns, options);
    if (next !== null) setActive(next);
  };

  const scrollToOpening = ({ nativeEvent }: LayoutChangeEvent) =>
    scroll.current?.scrollTo({ y: Math.max(nativeEvent.layout.y - TOUCH_TARGET, 0), animated: false });
  const rows = rowsOf(options, columns).map((row, rowIndex) => (
    <OptionRow
      key={row[0]?.value}
      row={row}
      start={rowIndex * columns}
      columns={columns}
      testId={testId}
      stretch={!scrollable}
      active={active}
      buttons={buttons}
      onActive={setActive}
      onPick={onPick}
      onLayout={scrollable && rowIndex === openingRow ? scrollToOpening : undefined}
    />
  ));

  const content = { gap: theme.spacing(1), padding: theme.spacing(0.5) };
  return (
    <View
      id={id}
      role="group"
      aria-label={ariaLabel}
      testID={testId}
      style={StyleSheet.absoluteFill}
      {...webKeyDown(handleKeyDown)}
    >
      {scrollable ? (
        <ScrollView ref={scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={content}>
          {rows}
        </ScrollView>
      ) : (
        <View style={[styles.stretch, content]}>{rows}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  stretch: { flexGrow: 1 },
  blank: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  option: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
