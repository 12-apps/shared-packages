import * as React from 'react';
import {
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { ToggleGroupLook, ToggleGroupTone, ToggleOption } from './ToggleGroup.base';
import { FramedContent, LabelRuler, useWidestLabel } from './ToggleGroup.framed-label.native';
import { contentWidths, holdsContent, withInverseChoice } from './ToggleGroup.framed-variants.native';
import { FRAMED_FRAME, groupedSizing, leastWidthPx, SEGMENT_FRAME, segmentPart, type GroupedSizing, type SegmentPart } from './ToggleGroup.metrics';
import { fieldDisabledOf, fieldGroundOf, fieldLineOf, surfaceDisabledOf } from './ToggleGroup.tones';
import type { TintablePaint, ToggleGroupProps } from './ToggleGroup.types.native';
import { webAria } from '../../../platform/aria';
import { controlHandle } from '../../../platform/control-handle.native';
import type { PressOperated } from '../../../platform/control-press';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';
import type { TooltipHold, TooltipHoldRuled } from '../../../platform/tooltip-press';
import { renderTextChildren } from '../../../platform/text-children';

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

interface Paint extends TintablePaint {
  frame: ViewStyle;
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
      // A chosen part keeps its own ink while it is off, as on the web: the disabled ink cannot be read on the fill.
      color: chosen ? (quiet ? theme.palette.text.primary : fill.contrastText) : disabled ? theme.palette.text.disabled : theme.palette.text.primary,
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
});

/** The palette entry `color` names; `primary` for one the theme has none of. */
const fillOf = (theme: UiTheme, color: string) => theme.palette[color as ColorValue] ?? theme.palette.primary;

/** The grouped paint under the caller's `selection`: a tint rewrites it. */
const groupedChoice = (paint: Paint, theme: UiTheme, fill: UiPaletteColor, selection: ToggleGroupProps['selection']): Paint =>
  typeof selection === 'function' ? selection(paint, theme, fill) : paint;

/** The paint for the props' look. */
function paintFor(theme: UiTheme, props: ToggleGroupProps): Paint {
  const { color = 'primary', size = 'md', look = 'grouped', tone = 'surface', fullWidth } = props;
  const fill = fillOf(theme, color);
  if (look === 'grouped' || look === 'framed') {
    const args = { quiet: props.selection === 'quiet', sizing: groupedSizing(props) };
    return look === 'framed'
      ? withInverseChoice(framedPaint(theme, fill, size, { ...args, fullWidth: fullWidth ?? true }), theme, props.selection)
      : groupedChoice(groupedPaint(theme, fill, size, { ...args, fullWidth: fullWidth === true }), theme, fill, props.selection);
  }
  const part = segmentPart(look, tone, leastWidthPx(props.partMinWidth), props.partMinHeight, props.partPaddingX);
  return segmentedPaint(theme, fill, size, look, tone, part, fullWidth ?? true);
}

/** What `inputRef` hands out, and the ref each option's view is kept by. */
function useOptionFocus({ inputRef, options, value, disabled }: ToggleGroupProps): (option: string) => (node: View | null) => void {
  const nodes = React.useRef(new Map<string, View | null>());
  React.useImperativeHandle(inputRef, () => controlHandle(() => {
    const on = options.filter((option) => !disabled && option.disabled !== true);
    const target = on.find((option) => isChosen(value, option.value)) ?? on[0];
    return target && nodes.current.get(target.value);
  }), [options, value, disabled]);
  return (option) => (node) => {
    nodes.current.set(option, node);
  };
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
  const keepOption = useOptionFocus(props);
  const hugs = props.look === 'framed' && props.fullWidth === false;
  const holds = holdsContent(props);
  const stacked = props.iconPosition === 'top';
  const least = contentWidths(theme, paint.frame, { holds, widest: labels.widest, sidePadding: paint.sidePadding, count: options.length });
  // A `Tooltip` writes these two on the group it is given; the options take the touch.
  const { onPressIn, onLongPress } = props as TooltipHold;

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
      style={[least.frame, style]}
    >
      {options.map((option, index) => {
        const chosen = isChosen(value, option.value);
        const off = disabled || option.disabled === true;
        const previousChosen = index > 0 && isChosen(value, options[index - 1]!.value);
        return (
          <Pressable
            key={option.value}
            ref={keepOption(option.value)}
            testID={`${dataTestId}-item-${option.value}`}
            role="button"
            aria-pressed={chosen}
            aria-label={option.ariaLabel ?? option.label}
            accessibilityHint={props.accessibilityHint}
            disabled={off}
            aria-disabled={off}
            onPress={press(option)}
            onPressIn={onPressIn}
            onLongPress={onLongPress}
            style={[paint.part(chosen, off, index === 0, previousChosen), least.part]}
          >
            {paint.sidePadding === undefined ? (
              <View style={styles.content}>
                {renderTextChildren(option.icon, { color: paint.label(chosen, off).color })}
                <RNText style={paint.label(chosen, off)} numberOfLines={paint.labelLines}>{option.label}</RNText>
              </View>
            ) : (
              <FramedContent
                option={option}
                sidePadding={paint.sidePadding}
                labelStyle={paint.label(chosen, off)}
                width={hugs ? labels.widest : 0}
                stacked={stacked}
              />
            )}
          </Pressable>
        );
      })}
      {hugs || holds ? (
        <LabelRuler options={options} labelStyle={paint.label(false, false)} report={labels.report} testID={`${dataTestId}-ruler`} stacked={stacked} />
      ) : null}
    </View>
  );
});

(ToggleGroup as TooltipHoldRuled).takesTooltipHold = true;
/** The group is read as one while it is off, so it says what is chosen in it. */
(ToggleGroup as NoPressRuled<ToggleGroupProps>).readsWhenOffAs = ({ options, value }) =>
  readsValue(options.filter((option) => isChosen(value, option.value)).map((option) => option.ariaLabel ?? option.label).join(', '));
(ToggleGroup as PressOperated).changesByPress = true;
ToggleGroup.displayName = 'ToggleGroup';
(ToggleGroup as { inlineLevel?: (props: ToggleGroupProps) => boolean }).inlineLevel = ({ fullWidth }) => fullWidth !== true;
