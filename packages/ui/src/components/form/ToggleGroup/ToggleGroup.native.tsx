import * as React from 'react';
import {
  Pressable,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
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
  // Out of flow and wider than any label, so a measure reads the label's own width.
  framedRuler: { position: 'absolute', left: 0, top: 0, width: 10000, flexDirection: 'row' },
  framedSeat: { maxWidth: '100%', alignItems: 'center' },
});

/** One label's measure: whether it is being taken, under which signature, and where it reports. */
interface LabelMeasure {
  signature: string;
  report: (width: number) => void;
}

/**
 * A `framed` part's label, on one line, between two spacers that shrink before
 * the label is cut. A control that hugs its parts holds each label at `width`,
 * the widest one's, so the parts are equal. While `measure` is set the label is
 * laid out out of flow, so neither `width` nor a narrow parent limits what it
 * reports.
 */
function FramedContent({ option, sidePadding, labelStyle, width, measure }: {
  option: ToggleOption;
  sidePadding: number;
  labelStyle: TextStyle;
  width: number;
  measure: LabelMeasure | undefined;
}): React.JSX.Element {
  const spacer = <View style={{ width: sidePadding, flexShrink: 1 }} />;
  return (
    <>
      {spacer}
      <View style={[styles.framedContent, width > 0 ? { width } : null]}>
        <View style={measure ? styles.framedRuler : styles.framedSeat}>
          {/* A device reports a layout only when it changes: a new signature mounts a new row. */}
          <View key={measure?.signature} style={styles.framedRow} onLayout={measure && ((event) => measure.report(event.nativeEvent.layout.width))}>
            {option.icon}
            <RNText numberOfLines={1} style={[labelStyle, styles.framedLabel]}>
              {option.label}
            </RNText>
          </View>
        </View>
      </View>
      {spacer}
    </>
  );
}

/** What a label's width depends on: the words, an icon's size, the type and the device's font scale. */
function labelSignature(options: readonly ToggleOption[], type: TextStyle, fontScale: number): string {
  const iconSize = (icon: React.ReactNode) =>
    React.isValidElement<{ size?: unknown }>(icon) ? (icon.props.size ?? true) : Boolean(icon);
  return JSON.stringify([
    [type.fontSize, type.fontWeight, type.fontFamily, type.letterSpacing, fontScale],
    options.map((option) => [option.value, option.label, iconSize(option.icon)]),
  ]);
}

interface Measured {
  signature: string;
  widths: Readonly<Record<string, number>>;
  /** The last width every label was held at, kept while a new measure is out. */
  held: number;
}

/**
 * The width a `framed` control that hugs its parts holds every label at: the
 * widest of the options drawn, a point over so a rounded-down measure cuts
 * nothing. Each label is measured once per signature, unconstrained, so a parent
 * that narrows or widens is answered by layout alone.
 */
function useWidestLabel(options: readonly ToggleOption[], hugs: boolean, type: TextStyle): {
  widest: number;
  measure: (value: string) => LabelMeasure | undefined;
} {
  const { fontScale } = useWindowDimensions();
  const [measured, setMeasured] = React.useState<Measured>({ signature: '', widths: {}, held: 0 });
  if (!hugs) return { widest: 0, measure: () => undefined };
  const signature = labelSignature(options, type, fontScale);
  const pending = measured.signature !== signature || options.some((option) => measured.widths[option.value] === undefined);
  const report = (value: string) => (width: number) =>
    setMeasured((known) => {
      const widths = { ...(known.signature === signature ? known.widths : {}), [value]: width };
      const all = options.every((option) => widths[option.value] !== undefined);
      const held = all ? Math.ceil(Math.max(...options.map((option) => widths[option.value]!))) + 1 : known.held;
      return { signature, widths, held };
    });
  return {
    widest: measured.held,
    measure: (value) => (pending ? { signature, report: report(value) } : undefined),
  };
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
  const labels = useWidestLabel(options, props.look === 'framed' && props.fullWidth === false, paint.label(false, false));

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
                width={labels.widest}
                measure={labels.measure(option.value)}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
});

ToggleGroup.displayName = 'ToggleGroup';
