import * as React from 'react';
import {
  Text as RNText,
  View,
  type AccessibilityActionEvent,
  type BlurEvent,
  type FocusEvent,
  type LayoutChangeEvent,
} from 'react-native';

import type { SliderBaseProps } from './Slider.base';
import {
  areaStyle,
  bubbleStyle,
  bubbleTextStyle,
  headerTextStyle,
  markLabelBox,
  markLabelStyle,
  markStyle,
  railStyle,
  sliderLook,
  thumbHitStyle,
  thumbStyle,
  trackStyle,
  type SliderLook,
} from './Slider.look.native';
import { useSliderState, type SliderState } from './Slider.state.native';
import type { SliderProps } from './Slider.types.native';
import {
  isMarkActive,
  marksOf,
  thumbValues,
  trackSpan,
  valueToPercent,
  type SliderRules,
} from './Slider.values';
import { webAria } from '../../../platform/aria';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { withDefaults } from '../../../utils/withDefaults';

/** `Slider.tsx`'s own defaults, plus the ones MUI fills in on the web. */
const DEFAULTS = {
  variant: 'default',
  color: 'primary',
  size: 'md',
  showValue: false,
  glow: false,
  glass: false,
  gradient: false,
  showMarks: false,
  unit: '',
  min: 0,
  max: 100,
  step: 1,
  shiftStep: 10,
  disabled: false,
  disableSwap: false,
  track: 'normal',
  orientation: 'horizontal',
  scale: (value: number) => value,
} satisfies Partial<SliderBaseProps>;

type Resolved = SliderProps & {
  [K in keyof typeof DEFAULTS]-?: NonNullable<SliderBaseProps[K]> | (K extends 'step' ? null : never);
} & { 'data-testid'?: string };

const SURFACE = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const ADJUST_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }] as const;

/** What a screen reader's swipe up and down on the slider do. */
export function adjustActions(onAdjust: (direction: 1 | -1) => void): {
  accessibilityActions: ReadonlyArray<{ name: string }>;
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
} {
  return {
    accessibilityActions: ADJUST_ACTIONS,
    onAccessibilityAction: ({ nativeEvent }) => {
      if (nativeEvent.actionName === 'increment') onAdjust(1);
      if (nativeEvent.actionName === 'decrement') onAdjust(-1);
    },
  };
}

/** One value as the caller wants it read. */
const readOne = ({ formatValue, unit }: Resolved, value: number): string =>
  `${formatValue ? formatValue(value) : value}${unit}`;

/** The header's value: a range renders as `low - high`. */
const readAll = (props: Resolved, values: number[], range: boolean): string => {
  const low = readOne(props, values[0] ?? props.min);
  return range ? `${low} - ${readOne(props, values[1] ?? props.min)}` : low;
};

/** What the bubble shows: MUI's `valueLabelFormat` over the scaled value. */
function bubbleContent({ valueLabelFormat, scale }: Resolved, value: number, index: number): React.ReactNode {
  if (typeof valueLabelFormat === 'function') return valueLabelFormat(scale(value), index);
  return valueLabelFormat ?? scale(value);
}

const Header = ({ props, text }: { props: Resolved; text: string }): React.JSX.Element | null => {
  const theme = useUiTheme();
  const { label, showValue, dataTestId } = props;
  if (!label && !showValue) return null;
  const testId = (suffix: string) => (dataTestId ? `${dataTestId}-${suffix}` : undefined);
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: theme.spacing(1),
        marginBottom: theme.spacing(2),
      }}
    >
      {label ? (
        <RNText testID={testId('label')} style={headerTextStyle(theme, 'label')}>
          {label}
        </RNText>
      ) : null}
      {showValue ? (
        <RNText testID={testId('value-label')} style={headerTextStyle(theme, 'value')}>
          {text}
        </RNText>
      ) : null}
    </View>
  );
};

interface PartProps {
  props: Resolved;
  look: SliderLook;
  values: number[];
  percentOf: (value: number) => number;
}

/** The marks and their words; `railLength` is 0 until the slider is laid out. */
const Marks = ({
  props,
  look,
  values,
  percentOf,
  marks,
  railLength,
}: PartProps & { marks: ReturnType<typeof marksOf>; railLength: number }): React.JSX.Element => {
  const labelled = marks.filter(({ label }) => label !== undefined && label !== null);
  const at = labelled.map(({ value }) => percentOf(value)).sort((a, b) => a - b);
  const closest = Math.min(100, ...at.slice(1).map((percent, index) => percent - (at[index] ?? 0)));
  /** Up to the next mark's words, and not far past the end of the rail. */
  const roomFor = (percent: number): number =>
    Math.min((closest / 100) * railLength, (Math.min(percent, 100 - percent) / 50) * railLength + 48);
  return (
    <>
      {marks.map(({ value }) => (
        <View
          key={value}
          style={markStyle(look, percentOf(value), isMarkActive(value, values, props.track))}
        />
      ))}
      {labelled.map(({ value, label }) => (
        <View key={value} style={markLabelBox(look, percentOf(value), roomFor(percentOf(value)))}>
          <RNText style={markLabelStyle(look, isMarkActive(value, values, props.track))}>{label}</RNText>
        </View>
      ))}
    </>
  );
};

/** The name, value and range each thumb is announced with. */
function thumbAria(props: Resolved, value: number, index: number): object {
  const { label, getAriaLabel, getAriaValueText, scale, min, max, orientation, disabled } = props;
  return {
    'aria-label': props['aria-label'] ?? props.accessibilityLabel ?? getAriaLabel?.(index) ?? label,
    'aria-valuemin': scale(min),
    'aria-valuemax': scale(max),
    'aria-valuenow': scale(value),
    'aria-valuetext':
      getAriaValueText?.(scale(value), index) ?? props['aria-valuetext'] ?? readOne(props, value),
    'aria-orientation': orientation,
    'aria-labelledby': props['aria-labelledby'],
    ...(disabled && { 'aria-disabled': true }),
    ...webAria({ 'aria-describedby': (props as { 'aria-describedby'?: string })['aria-describedby'] }),
  };
}

const Thumb = ({
  props,
  look,
  value,
  index,
  percent,
  state,
}: Omit<PartProps, 'values' | 'percentOf'> & {
  value: number;
  index: number;
  percent: number;
  state: SliderState;
}): React.JSX.Element => {
  const [focused, setFocused] = React.useState(false);
  const { disabled, dataTestId, onFocus, onBlur, showValue } = props;
  const active = !disabled && (focused || state.dragged === index);
  const display = props.valueLabelDisplay ?? (showValue ? 'auto' : 'off');
  const bubble = display === 'on' || (display === 'auto' && active);

  return (
    <View
      ref={(node) => {
        state.thumbRefs.current[index] = node;
      }}
      accessible
      role="slider"
      focusable={!disabled}
      {...thumbAria(props, value, index)}
      {...adjustActions((direction) => state.onAdjust(index, direction))}
      {...webKeyDown((event) => state.onKey(index, event))}
      {...state.thumbHandlers(index)}
      onFocus={(event: FocusEvent) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event: BlurEvent) => {
        setFocused(false);
        onBlur?.(event);
      }}
      testID={dataTestId ? `${dataTestId}-thumb` : undefined}
      style={[thumbHitStyle(look, percent), active && { zIndex: 1 }]}
    >
      <View style={thumbStyle(look, active)} />
      {bubble ? (
        <View style={bubbleStyle(look)}>
          <RNText style={bubbleTextStyle(look)}>{bubbleContent(props, value, index)}</RNText>
        </View>
      ) : null}
    </View>
  );
};

/** The caller's value, or this slider's own once the caller gave none. */
function useSliderValue({ value, defaultValue, min, max }: Resolved): {
  values: number[];
  range: boolean;
  setValue: (next: number | number[]) => void;
} {
  const [own, setOwn] = React.useState(defaultValue);
  const shown = value ?? own;
  return { values: thumbValues(shown, min, max), range: typeof shown === 'object', setValue: setOwn };
}

/** The `View` props a caller may still put on the slider's area. */
const OWN_PROPS = [
  ...Object.keys(DEFAULTS),
  'accessibilityLabel', 'aria-describedby', 'aria-label', 'aria-labelledby', 'aria-valuetext',
  'customMarks', 'data-testid', 'dataTestId', 'defaultValue', 'formatValue', 'getAriaLabel',
  'getAriaValueText', 'label', 'loading', 'marks', 'name', 'onBlur', 'onChange',
  'onChangeCommitted', 'onClick', 'onFocus', 'onLayout', 'onPress', 'pulse', 'ripple', 'style',
  'testID', 'thumbIcon', 'value', 'valueLabelDisplay', 'valueLabelFormat',
];
const areaProps = (props: object): object =>
  Object.fromEntries(Object.entries(props).filter(([key]) => !OWN_PROPS.includes(key)));

/**
 * The native `Slider`: a rail, a track and one thumb per value, drawn here and
 * moved by a drag, a tap, a key or a screen reader's adjust action.
 */
export const Slider = React.forwardRef<View, SliderProps>((given, ref) => {
  const props = withDefaults(given, DEFAULTS as Partial<SliderProps>) as Resolved;
  const { min, max, step, shiftStep, disableSwap, dataTestId, style, onLayout, track } = props;
  const look = sliderLook(useUiTheme(), props);
  const { values, range, setValue } = useSliderValue(props);

  const marks = marksOf(props, { min, max, step });
  const stops = marks.map(({ value }) => value).sort((a, b) => a - b);
  const rules: SliderRules = { min, max, step, shiftStep, stops, disableSwap };

  const length = React.useRef(0);
  const [railLength, setRailLength] = React.useState(0);
  const state = useSliderState({
    props, values, range, rules, length, setValue, vertical: look.vertical,
  });

  const percentOf = (value: number): number => valueToPercent(value, min, max);
  const span = trackSpan(values.map(percentOf));
  const parts = { props, look, values, percentOf };

  return (
    <View testID={dataTestId} style={{ width: '100%' }}>
      <Header props={props} text={readAll(props, values, range)} />
      <View style={{ paddingHorizontal: look.theme.spacing(1) }}>
        <View
          {...areaProps(props)}
          {...state.panHandlers}
          ref={ref}
          testID={props.testID ?? props['data-testid'] ?? (dataTestId ? `${dataTestId}-slider` : undefined)}
          onLayout={(event: LayoutChangeEvent) => {
            const { width, height } = event.nativeEvent.layout;
            length.current = look.vertical ? height : width;
            setRailLength(length.current);
            onLayout?.(event);
          }}
          style={[areaStyle(look, marks.some(({ label }) => label !== undefined && label !== null)), style]}
        >
          <View style={SURFACE} {...state.surfaceHandlers} />
          <View style={railStyle(look)} />
          {track === false ? null : (
            <View
              testID={dataTestId ? `${dataTestId}-track` : undefined}
              style={trackStyle(look, span.start, span.end)}
            />
          )}
          <Marks {...parts} marks={marks} railLength={railLength} />
          {values.map((value, index) => (
            <Thumb
              key={index}
              props={props}
              look={look}
              value={value}
              index={index}
              percent={percentOf(value)}
              state={state}
            />
          ))}
        </View>
      </View>
    </View>
  );
});

Slider.displayName = 'Slider';
