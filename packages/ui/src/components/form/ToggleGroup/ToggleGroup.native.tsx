import * as React from 'react';
import {
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { ToggleGroupLook, ToggleGroupTone, ToggleOption } from './ToggleGroup.base';
import { FRAMED_FRAME, groupedSizing, SEGMENT_FRAME, segmentPart, type GroupedSizing, type SegmentPart } from './ToggleGroup.metrics';
import { fieldDisabledOf, fieldGroundOf, fieldLineOf, surfaceDisabledOf } from './ToggleGroup.tones';
import type { ToggleGroupProps } from './ToggleGroup.types.native';
import { webAria } from '../../../platform/aria';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';

/** The web's per-size padding (px) and type size, `ToggleGroup.tsx`'s `sizeMap`. */
const SIZE: Record<SizeValue, { px: number; fontSize: number }> = {
  xs: { px: 8, fontSize: 12 },
  sm: { px: 12, fontSize: 14 },
  md: { px: 16, fontSize: 16 },
  lg: { px: 20, fontSize: 18 },
  xl: { px: 24, fontSize: 20 },
};

const isChosen = (value: ToggleGroupProps['value'], option: string): boolean =>
  Array.isArray(value) ? value.includes(option) : value === option;

/** What a press reports, as MUI's `ToggleButtonGroup` does. */
function nextValue(value: ToggleGroupProps['value'], option: string, multiple: boolean): string | string[] | null {
  if (!multiple) return value === option ? null : option;
  const list = Array.isArray(value) ? value : [];
  return list.includes(option) ? list.filter((v) => v !== option) : [...list, option];
}

interface Paint {
  frame: ViewStyle;
  part: (chosen: boolean, disabled: boolean, first: boolean, previousChosen: boolean) => ViewStyle;
  label: (chosen: boolean, disabled: boolean) => TextStyle;
  /** `framed` only: each side padding, a spacer that gives its room to the label. */
  sidePadding?: number;
}

interface GroupedArgs {
  quiet: boolean;
  fullWidth: boolean;
  /** The caller's sizing over the size's own (`groupedSizing`). */
  sizing: GroupedSizing;
}

/** The grouped frame: a row, at `groupHeight` with its parts centred when one is given. */
function groupedFrame(fullWidth: boolean, groupHeight: number | undefined): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: fullWidth ? 'nowrap' : 'wrap',
    alignSelf: fullWidth ? 'stretch' : 'flex-start',
    ...(groupHeight === undefined ? {} : { height: groupHeight, alignItems: 'center' }),
  };
}

function groupedPaint(theme: UiTheme, fill: UiPaletteColor, size: SizeValue, { quiet, fullWidth, sizing }: GroupedArgs): Paint {
  const px = sizing.px === undefined ? SIZE[size].px : theme.spacing(sizing.px);
  const fontSize = sizing.fontSize ?? SIZE[size].fontSize;
  const margin = theme.spacing(0.5);
  return {
    frame: groupedFrame(fullWidth, sizing.groupHeight),
    part: (chosen) => ({
      ...(fullWidth ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : {}),
      marginHorizontal: margin,
      marginVertical: sizing.groupHeight === undefined ? margin : 0,
      minHeight: sizing.minHeight ?? fieldHeightPx(theme.fieldHeight, size),
      paddingHorizontal: px,
      borderRadius: theme.radius.field,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: chosen ? (quiet ? theme.palette.action.selected : fill.main) : 'transparent',
      ...(chosen && quiet ? { borderWidth: 1, borderColor: theme.palette.text.secondary } : {}),
    }),
    label: (chosen, disabled) => ({
      fontSize,
      fontWeight: String(sizing.fontWeight) as TextStyle['fontWeight'],
      fontFamily: theme.typography.fontFamily,
      color: disabled ? theme.palette.text.disabled : chosen && !quiet ? fill.contrastText : theme.palette.text.primary,
    }),
  };
}

/** A part's ground and ink: the fill or the ground, or the tone's disabled pair (FUT-3830) — the web's `disabledSx`. */
function segmentColours(
  theme: UiTheme,
  fill: UiPaletteColor,
  tone: ToggleGroupTone,
  ground: string,
): (chosen: boolean, disabled: boolean) => { ground: string; ink: string } {
  const greyed =
    tone === 'field'
      ? fieldDisabledOf(theme.palette)
      : surfaceDisabledOf(theme.palette);
  return (chosen, disabled) => {
    if (disabled) return chosen ? { ground: greyed.chosenGround, ink: greyed.chosenInk } : { ground: greyed.ground, ink: greyed.ink };
    return chosen ? { ground: fill.main, ink: fill.contrastText } : { ground, ink: theme.palette.text.primary };
  };
}

/**
 * The `framed` look: the grouped parts, equal and on the paper ground, in one
 * frame. A disabled part reads disabled, the chosen one included (FUT-3830).
 */
function framedPaint(theme: UiTheme, fill: UiPaletteColor, size: SizeValue, args: GroupedArgs): Paint {
  const grouped = groupedPaint(theme, fill, size, { ...args, fullWidth: true });
  const paper = theme.palette.background.paper;
  const greyed = surfaceDisabledOf(theme.palette);
  return {
    frame: {
      flexDirection: 'row',
      alignSelf: args.fullWidth ? 'stretch' : 'flex-start',
      maxWidth: '100%',
      padding: FRAMED_FRAME.padding,
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: theme.palette.divider,
      borderRadius: FRAMED_FRAME.radius,
      backgroundColor: paper,
    },
    part: (chosen, disabled, first, previousChosen) => ({
      ...grouped.part(chosen, disabled, first, previousChosen),
      // Equal parts: a row that hugs them holds every label at the widest one's width.
      flexBasis: args.fullWidth ? 0 : 'auto',
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
      paddingHorizontal: 0,
      flexDirection: 'row',
      ...(chosen ? {} : { backgroundColor: paper }),
      // A quiet choice is ringed by a border: every part keeps its room, so they stay equal.
      ...(args.quiet ? { borderWidth: FIELD_BORDER_WIDTH, borderColor: chosen ? theme.palette.text.secondary : 'transparent' } : {}),
      ...(disabled ? { backgroundColor: chosen ? greyed.chosenGround : greyed.ground } : {}),
    }),
    label: (chosen, disabled) => ({
      ...grouped.label(chosen, disabled),
      ...(disabled ? { color: chosen ? greyed.chosenInk : greyed.ink } : {}),
    }),
    sidePadding: args.sizing.px === undefined ? SIZE[size].px : theme.spacing(args.sizing.px),
  };
}

function segmentedPaint(
  theme: UiTheme,
  fill: UiPaletteColor,
  size: SizeValue,
  look: Exclude<ToggleGroupLook, 'grouped' | 'framed'>,
  tone: ToggleGroupTone,
  part: SegmentPart,
  fullWidth: boolean,
): Paint {
  const line = tone === 'field' ? fieldLineOf(theme.palette) : theme.palette.divider;
  const ground = tone === 'field' ? fieldGroundOf(theme.palette) : theme.palette.background.paper;
  const fit = look === 'fit';
  const fontSize = part.fontSize ?? SIZE[size].fontSize;
  const colours = segmentColours(theme, fill, tone, ground);
  return {
    frame: {
      flexDirection: 'row',
      alignSelf: fit || !fullWidth ? 'flex-start' : 'stretch',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: line,
      borderRadius: SEGMENT_FRAME.radius,
      overflow: 'hidden',
      maxWidth: '100%',
    },
    part: (chosen, disabled, first, previousChosen) => ({
      ...(fit ? { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 }),
      minWidth: part.minWidth,
      minHeight: part.minHeight,
      paddingHorizontal: theme.spacing(part.px),
      paddingVertical: theme.spacing(part.py),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colours(chosen, disabled).ground,
      ...(first
        ? {}
        : {
            borderLeftWidth: FIELD_BORDER_WIDTH,
            borderLeftColor: tone === 'field' && chosen && !previousChosen && !disabled ? fill.main : line,
          }),
    }),
    label: (chosen, disabled) => ({
      fontSize,
      ...(part.lineHeight === undefined ? {} : { lineHeight: Math.round(fontSize * part.lineHeight) }),
      textAlign: 'center',
      fontWeight: String(chosen ? part.chosenWeight : 500) as TextStyle['fontWeight'],
      fontFamily: theme.typography.fontFamily,
      color: colours(chosen, disabled).ink,
    }),
  };
}

/** The error state and its description, for a browser: on the group alone, as on the web. */
const fieldAria = ({ 'aria-invalid': invalid, 'aria-describedby': describedBy }: ToggleGroupProps): object =>
  webAria({
    ...(invalid === undefined ? {} : { 'aria-invalid': invalid }),
    ...(describedBy === undefined ? {} : { 'aria-describedby': describedBy }),
  });

const styles = StyleSheet.create({
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  framedContent: { flexShrink: 0, maxWidth: '100%', overflow: 'hidden', alignItems: 'center' },
  framedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  framedLabel: { flexShrink: 1, minWidth: 0 },
  // Takes no room and draws nothing; its track is wider than any label, so a row in it has the label's own width.
  ruler: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0 },
  rulerTrack: { width: 10000, alignItems: 'flex-start' },
});

/** A label and its icon on one line. */
function LabelRow({ icon, words, labelStyle, onLayout }: {
  icon: React.ReactNode;
  words: string;
  labelStyle: TextStyle;
  onLayout?: (event: LayoutChangeEvent) => void;
}): React.JSX.Element {
  return (
    <View style={styles.framedRow} onLayout={onLayout}>
      {icon}
      <RNText numberOfLines={1} style={[labelStyle, styles.framedLabel]}>
        {words}
      </RNText>
    </View>
  );
}

/**
 * A `framed` part's label between two spacers that shrink before the label is
 * cut. A control that hugs its parts holds each label at `width`, the widest
 * one's, so the parts are equal.
 */
function FramedContent({ option, sidePadding, labelStyle, width }: {
  option: ToggleOption;
  sidePadding: number;
  labelStyle: TextStyle;
  width: number;
}): React.JSX.Element {
  const spacer = <View style={{ width: sidePadding, flexShrink: 1 }} />;
  return (
    <>
      {spacer}
      <View style={[styles.framedContent, width > 0 ? { width } : null]}>
        <LabelRow icon={option.icon} words={option.label} labelStyle={labelStyle} />
      </View>
      {spacer}
    </>
  );
}

/**
 * The ruler's words: the label, drawn the same, that a search for the label does
 * not find. Word joiners have no width; the last one covers a one-letter label.
 */
const unsearchable = (label: string): string => `${label.replace(/([A-Za-z0-9])(?=[A-Za-z0-9])/g, '$1\u2060')}\u2060`;

/**
 * Every label once more, unseen and out of a screen reader's reach, where
 * nothing limits it. It stays listening, so whatever changes a label's own size
 * is taken: new words, a new type size, a font that arrives late, a control
 * shown after being mounted hidden.
 */
function LabelRuler({ options, labelStyle, report, testID }: {
  options: readonly ToggleOption[];
  labelStyle: TextStyle;
  report: (value: string, width: number) => void;
  testID: string;
}): React.JSX.Element {
  return (
    <View testID={testID} style={styles.ruler} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      <View style={styles.rulerTrack}>
        {options.map((option) => (
          <LabelRow
            key={option.value}
            icon={option.icon}
            words={unsearchable(option.label)}
            labelStyle={labelStyle}
            onLayout={(event) => report(option.value, event.nativeEvent.layout.width)}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * The width a `framed` control that hugs its parts holds every label at: the
 * widest of the options drawn, a point over so a rounded-down measure cuts
 * nothing. A width of 0 is a label not laid out (hidden), never a measure: the
 * last good one stays.
 */
function useWidestLabel(options: readonly ToggleOption[]): {
  widest: number;
  report: (value: string, width: number) => void;
} {
  const [widths, setWidths] = React.useState<Readonly<Record<string, number>>>({});
  const report = React.useCallback((value: string, width: number) => {
    if (width > 0) setWidths((known) => (known[value] === width ? known : { ...known, [value]: width }));
  }, []);
  const measured = options.flatMap((option) => widths[option.value] ?? []);
  return { widest: measured.length > 0 ? Math.ceil(Math.max(...measured)) + 1 : 0, report };
}

/** The palette entry `color` names; `primary` for one the theme has none of. */
const fillOf = (theme: UiTheme, color: string) => theme.palette[color as ColorValue] ?? theme.palette.primary;

/** The paint for the props' look. */
function paintFor(theme: UiTheme, props: ToggleGroupProps): Paint {
  const { color = 'primary', size = 'md', look = 'grouped', tone = 'surface', fullWidth } = props;
  const fill = fillOf(theme, color);
  if (look === 'grouped' || look === 'framed') {
    const args = { quiet: props.selection === 'quiet', sizing: groupedSizing(props) };
    return look === 'framed'
      ? framedPaint(theme, fill, size, { ...args, fullWidth: fullWidth ?? true })
      : groupedPaint(theme, fill, size, { ...args, fullWidth: fullWidth === true });
  }
  const part = segmentPart(look, tone, props.partMinWidth, props.partMinHeight, props.partPaddingX);
  return segmentedPaint(theme, fill, size, look, tone, part, fullWidth ?? true);
}

/**
 * The native `ToggleGroup`: the same options, looks and test ids on a row of
 * `Pressable`s, with the web's semantics — a `group` of `button`s, each saying
 * whether it is pressed (`aria-pressed`), as MUI's `ToggleButton` does.
 */
export const ToggleGroup = React.forwardRef<View, ToggleGroupProps>(function ToggleGroup(props, ref) {
  const { variant, options, value, onChange, disabled = false, busy = false, dataTestId = 'toggle-group', style } = props;
  const theme = useUiTheme();
  const multiple = variant === 'multiple';
  const paint = paintFor(theme, props);
  const labels = useWidestLabel(options);
  const hugs = props.look === 'framed' && props.fullWidth === false;

  const press = (option: ToggleOption) => (event: GestureResponderEvent) => {
    if (busy) return;
    onChange?.(event, nextValue(value, option.value, multiple));
  };

  return (
    <View
      ref={ref}
      testID={resolveTestId({ testID: props.testID, 'data-testid': props['data-testid'] }, dataTestId)}
      role="group"
      aria-label={props['aria-label']}
      aria-busy={busy || undefined}
      {...fieldAria(props)}
      style={[paint.frame, style]}
    >
      {options.map((option, index) => {
        const chosen = isChosen(value, option.value);
        const off = disabled || option.disabled === true;
        const previousChosen = index > 0 && isChosen(value, options[index - 1]!.value);
        return (
          <Pressable
            key={option.value}
            testID={`${dataTestId}-item-${option.value}`}
            role="button"
            aria-pressed={chosen}
            aria-label={option.ariaLabel ?? option.label}
            accessibilityHint={props.accessibilityHint}
            disabled={off}
            aria-disabled={off}
            onPress={press(option)}
            style={paint.part(chosen, off, index === 0, previousChosen)}
          >
            {paint.sidePadding === undefined ? (
              <View style={styles.content}>
                {option.icon}
                <RNText style={paint.label(chosen, off)}>{option.label}</RNText>
              </View>
            ) : (
              <FramedContent
                option={option}
                sidePadding={paint.sidePadding}
                labelStyle={paint.label(chosen, off)}
                width={hugs ? labels.widest : 0}
              />
            )}
          </Pressable>
        );
      })}
      {hugs ? (
        <LabelRuler options={options} labelStyle={paint.label(false, false)} report={labels.report} testID={`${dataTestId}-ruler`} />
      ) : null}
    </View>
  );
});

/** The group is read as one while it is off, so it says what is chosen in it. */
(ToggleGroup as NoPressRuled<ToggleGroupProps>).readsWhenOffAs = ({ options, value }) =>
  readsValue(options.filter((option) => isChosen(value, option.value)).map((option) => option.ariaLabel ?? option.label).join(', '));
ToggleGroup.displayName = 'ToggleGroup';
(ToggleGroup as { inlineLevel?: (props: ToggleGroupProps) => boolean }).inlineLevel = ({ fullWidth }) => fullWidth !== true;
