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
import { contentWidths, holdsContent } from './ToggleGroup.framed-variants.native';
import { FRAMED_FRAME, groupedSizing, leastWidthPx, SEGMENT_FRAME, segmentPart, type GroupedSizing, type SegmentPart } from './ToggleGroup.metrics';
import type { TintablePaint, ToggleGroupProps, ToggleGroupTint } from './ToggleGroup.types.native';
import { webAria } from '../../../platform/aria';
import { controlHandle } from '../../../platform/control-handle.native';
import { OnPage } from '../../../platform/on-page.native';
import type { PressOperated } from '../../../platform/control-press';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { fieldLineOf, type GroupColours, partOf, standsOf, toggleGroupColours } from '../../../tokens/toggle-group-paint';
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

function groupedPaint(theme: UiTheme, colours: GroupColours, size: SizeValue, { quiet, fullWidth, sizing }: GroupedArgs): Paint {
  const px = sizing.px === undefined ? SIZE[size].px : theme.spacing(sizing.px);
  const fontSize = sizing.fontSize ?? SIZE[size].fontSize;
  const margin = theme.spacing(0.5);
  return {
    frame: groupedFrame(fullWidth, sizing.groupHeight),
    part: (chosen, disabled) => ({
      ...(fullWidth ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : {}),
      marginHorizontal: margin,
      marginVertical: sizing.groupHeight === undefined ? margin : 0,
      minHeight: sizing.minHeight ?? fieldHeightPx(theme.fieldHeight, size),
      paddingHorizontal: px,
      borderRadius: theme.radius.field,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: partOf(colours, chosen, disabled).ground,
      ...(chosen && quiet ? { borderWidth: 1, borderColor: colours.mark } : {}),
    }),
    label: (chosen, disabled) => ({
      fontSize,
      fontWeight: String(sizing.fontWeight) as TextStyle['fontWeight'],
      fontFamily: theme.typography.fontFamily,
      color: partOf(colours, chosen, disabled).ink,
    }),
  };
}

/**
 * The `framed` look: the grouped parts, equal and on the paper ground, in one
 * frame. A disabled part reads disabled, the chosen one included (FUT-3830).
 */
function framedPaint(theme: UiTheme, colours: GroupColours, size: SizeValue, args: GroupedArgs): Paint {
  const grouped = groupedPaint(theme, colours, size, { ...args, fullWidth: true });
  return {
    frame: {
      flexDirection: 'row',
      alignSelf: args.fullWidth ? 'stretch' : 'flex-start',
      maxWidth: '100%',
      padding: FRAMED_FRAME.padding,
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: theme.palette.divider,
      borderRadius: FRAMED_FRAME.radius,
      backgroundColor: colours.rest.ground,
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
      // A quiet choice is ringed by a border: every part keeps its room, so they stay equal.
      ...(args.quiet ? { borderWidth: FIELD_BORDER_WIDTH, borderColor: chosen ? colours.mark : 'transparent' } : {}),
    }),
    label: grouped.label,
    sidePadding: args.sizing.px === undefined ? SIZE[size].px : theme.spacing(args.sizing.px),
  };
}

function segmentedPaint(
  theme: UiTheme,
  colours: GroupColours,
  size: SizeValue,
  look: Exclude<ToggleGroupLook, 'grouped' | 'framed'>,
  tone: ToggleGroupTone,
  part: SegmentPart,
  fullWidth: boolean,
): Paint {
  const line = tone === 'field' ? fieldLineOf(theme.palette) : theme.palette.divider;
  const fit = look === 'fit';
  const fontSize = part.fontSize ?? SIZE[size].fontSize;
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
      backgroundColor: partOf(colours, chosen, disabled).ground,
      ...(first
        ? {}
        : {
            borderLeftWidth: FIELD_BORDER_WIDTH,
            borderLeftColor: tone === 'field' && chosen && !previousChosen && !disabled ? colours.chosen.ground : line,
          }),
    }),
    label: (chosen, disabled) => ({
      fontSize,
      ...(part.lineHeight === undefined ? {} : { lineHeight: Math.round(fontSize * part.lineHeight) }),
      textAlign: 'center',
      fontWeight: String(chosen ? part.chosenWeight : 500) as TextStyle['fontWeight'],
      fontFamily: theme.typography.fontFamily,
      color: partOf(colours, chosen, disabled).ink,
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
const fillOf = (theme: UiTheme, color = 'primary'): { color: string; role: UiPaletteColor } => {
  const role = theme.palette[color as ColorValue];
  return role ? { color, role } : { color: 'primary', role: theme.palette.primary };
};

const isTint = (selection: ToggleGroupProps['selection'], look: ToggleGroupLook): selection is ToggleGroupTint => typeof selection === 'function' && look === 'grouped';

/** Every colour of the group on what lies around it, as the web's. */
function coloursFor(theme: UiTheme, { color, look = 'grouped', tone, selection }: ToggleGroupProps): GroupColours {
  const drawn = typeof selection === 'function' ? 'fill' : selection;
  return toggleGroupColours(theme, {
    ...fillOf(theme, color),
    look,
    tone,
    selection: isTint(selection, look) ? 'outlined' : drawn,
    quietWash: theme.palette.action.selected,
  });
}

/** The paint for the props' look; a tint rewrites the grouped one. */
function paintFor(theme: UiTheme, props: ToggleGroupProps, colours: GroupColours): Paint {
  const { size = 'md', look = 'grouped', fullWidth, selection } = props;
  if (look === 'segmented' || look === 'fit') {
    const { tone = 'surface' } = props;
    const part = segmentPart(look, tone, leastWidthPx(props.partMinWidth), props.partMinHeight, props.partPaddingX);
    return segmentedPaint(theme, colours, size, look, tone, part, fullWidth ?? true);
  }
  const args = { quiet: selection === 'quiet', sizing: groupedSizing(props) };
  if (look === 'framed') return framedPaint(theme, colours, size, { ...args, fullWidth: fullWidth ?? true });
  const paint = groupedPaint(theme, colours, size, { ...args, fullWidth: fullWidth === true });
  return isTint(selection, look) ? selection(paint, theme, fillOf(theme, props.color).role) : paint;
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
  const colours = coloursFor(theme, props);
  const paint = paintFor(theme, props, colours);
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
            <OnPage own={standsOf(colours, chosen, off)}>
              {paint.sidePadding === undefined ? (
                <View style={[styles.content, paint.content]}>
                  {renderTextChildren(option.icon, { color: paint.label(chosen, off).color })}
                  <RNText style={paint.label(chosen, off)}>{option.label}</RNText>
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
            </OnPage>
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
