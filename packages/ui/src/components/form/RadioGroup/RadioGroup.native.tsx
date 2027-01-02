import * as React from 'react';
import {
  Pressable,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { RadioGroupVariant, RadioOption } from './RadioGroup.base';
import { columnsAt, hasLongLabel, TILE } from './RadioGroup.metrics';
import type { RadioGroupProps } from './RadioGroup.types.native';
import type { PressOperated } from '../../../platform/control-press';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { InlineLevel } from '../../../platform/inline-level';
import { tooltipHold, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { renderTextChildren } from '../../../platform/text-children';
import { inkFor } from '../../../tokens/ink-for';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * MUI's radio glyph per size: the ring MUI's 24-unit icon draws at 20 units,
 * so 20px for `md`, 5/6 of the small (20px) and large (35px) icons otherwise.
 * The dot is half the ring, the touch target 42px.
 */
const GLYPH: Record<SizeValue, number> = { xs: 15, sm: 17, md: 20, lg: 29, xl: 29 };
const TARGET = 42;
/** MUI's `action.selectedOpacity`, the chosen row's tint. */
const SELECTED_OPACITY = 0.08;

const testId = (base: string | undefined, suffix: string): string | undefined => (base ? `${base}-${suffix}` : undefined);

interface GlyphProps {
  chosen: boolean;
  off: boolean;
  /** The chosen radio's colour. */
  mark: string;
  theme: UiTheme;
  ring: number;
  target: number;
  testID?: string;
}

function Glyph({ chosen, off, mark, theme, ring, target, testID }: GlyphProps) {
  const ink = off ? theme.palette.text.disabled : chosen ? mark : theme.palette.text.secondary;
  return (
    <View testID={testID} style={{ width: target, height: target, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: 2, borderColor: ink, alignItems: 'center', justifyContent: 'center' }}>
        {chosen ? <View style={{ width: ring / 2, height: ring / 2, borderRadius: ring / 4, backgroundColor: ink }} /> : null}
      </View>
    </View>
  );
}

interface RowLook {
  row: (chosen: boolean, off: boolean) => ViewStyle;
  label: (off: boolean) => TextStyle;
  note: (off: boolean) => TextStyle;
  /** Whether the label and the description share one line, the description at its right edge. */
  inline: boolean;
  /** The chosen radio's colour, the radio's own ring and target where the look states them, and the room between options. */
  mark: string;
  ring?: number;
  target: number;
  gap: number;
}

/** The `tiles` look: a washed, rounded tile with a small radio, the description tight under the label; a disabled one fades whole. */
function tilesLook(theme: UiTheme, mark: string): RowLook {
  const words = (size: number, color: string): TextStyle => ({
    fontSize: size,
    lineHeight: size * TILE.lineHeight,
    fontFamily: theme.typography.fontFamily,
    color,
  });
  return {
    row: (_chosen, off) => ({
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: TILE.minHeight,
      paddingHorizontal: theme.spacing(1),
      paddingVertical: theme.spacing(0.5),
      borderRadius: theme.spacing(1),
      backgroundColor: theme.palette.action.hover,
      opacity: off ? TILE.disabledOpacity : 1,
    }),
    label: () => ({ ...words(TILE.label, wordHere(theme, 'primary')), marginLeft: theme.spacing(0.5) }),
    note: (off) => ({
      ...words(TILE.note, off ? wordHere(theme, 'primary') : inkFor(theme, { ink: wordHere(theme, 'secondary') })),
      marginLeft: theme.spacing(0.5),
    }),
    inline: false,
    mark,
    ring: (TILE.icon * 20) / 24,
    target: TILE.icon + 2 * TILE.inset,
    gap: theme.spacing(1),
  };
}

function lookFor(theme: UiTheme, fill: UiPaletteColor, variant: RadioGroupVariant, neutral: boolean): RowLook {
  if (variant === 'tiles') return tilesLook(theme, neutral ? wordHere(theme, 'primary') : fill.main);
  const body = theme.typography.sizes.md;
  const caption = theme.typography.sizes.xs;
  const family = theme.typography.fontFamily;
  if (variant !== 'rows') {
    return {
      row: () => ({ flexDirection: 'row', alignItems: 'center' }),
      label: (off) => ({ fontSize: body.fontSize, fontFamily: family, color: off ? theme.palette.text.disabled : wordHere(theme, 'primary') }),
      note: () => ({ fontSize: caption.fontSize, fontFamily: family, color: wordHere(theme, 'secondary') }),
      inline: false,
      mark: fill.main,
      target: TARGET,
      gap: theme.spacing(1),
    };
  }
  return {
    row: (chosen, off) => ({
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: theme.spacing(1.5),
      paddingVertical: theme.spacing(1),
      borderWidth: 1,
      borderRadius: theme.spacing(2),
      borderColor: chosen && !off ? fill.main : theme.palette.divider,
      backgroundColor: off ? theme.palette.action.hover : chosen ? alpha(fill.main, SELECTED_OPACITY) : 'transparent',
    }),
    label: (off) => ({
      fontSize: body.fontSize,
      fontWeight: '700',
      fontFamily: family,
      color: wordHere(theme, off ? 'secondary' : 'primary'),
    }),
    note: (off) => ({
      fontSize: caption.fontSize,
      fontFamily: family,
      color: wordHere(theme, 'secondary'),
      ...(off
        ? { fontWeight: '700', backgroundColor: theme.palette.action.selected, borderRadius: theme.spacing(1), paddingHorizontal: theme.spacing(1), overflow: 'hidden' }
        : {}),
    }),
    inline: true,
    mark: fill.main,
    target: TARGET,
    gap: theme.spacing(1.25),
  };
}

interface OptionProps {
  option: RadioOption;
  index: number;
  chosen: boolean;
  /** Whether this option's description is drawn. */
  noted: boolean;
  look: RowLook;
  theme: UiTheme;
  ring: number;
  dataTestId?: string;
  onPick: (option: RadioOption, event: GestureResponderEvent) => void;
  hold: TooltipHold;
}

/** One option: a `radio` that says whether it is checked, named by its label and description. */
function Option({ option, index, chosen, noted, look, theme, ring, dataTestId, onPick, hold }: OptionProps) {
  const off = option.disabled === true;
  const note = noted && option.description !== undefined ? option.description : null;
  return (
    <Pressable
      testID={option.dataTestId ?? testId(dataTestId, `option-${index}`)}
      role="radio"
      aria-checked={chosen}
      aria-label={note === null ? option.label : `${option.label} ${note}`}
      aria-disabled={off}
      disabled={off}
      onPress={(event) => onPick(option, event)}
      {...hold}
      style={look.row(chosen, off)}
    >
      <Glyph chosen={chosen} off={off} mark={look.mark} theme={theme} ring={look.ring ?? ring} target={look.target} testID={testId(dataTestId, `radio-${index}`)} />
      {renderTextChildren(option.icon, { color: look.label(off).color })}
      <View style={look.inline ? { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing(1) } : { flexShrink: 1 }}>
        <RNText testID={testId(dataTestId, `label-${index}`)} style={look.label(off)}>
          {option.label}
        </RNText>
        {note === null ? null : <RNText style={look.note(off)}>{note}</RNText>}
      </View>
    </Pressable>
  );
}

/** The group's label or helper line, in the error colour when the group is in error; nothing without words. */
function Line({ children, error, theme, testID, below }: { children: React.ReactNode; error: boolean; theme: UiTheme; testID?: string; below: boolean }) {
  if (!children) return null;
  const color = error ? theme.palette.danger.main : wordHere(theme, 'secondary');
  const place = below ? { marginTop: theme.spacing(1), fontSize: theme.typography.sizes.xs.fontSize } : { marginBottom: theme.spacing(1) };
  return (
    <RNText testID={testID} style={{ fontFamily: theme.typography.fontFamily, color, ...place }}>
      {children}
    </RNText>
  );
}

/**
 * The native `RadioGroup`: the same options, values and test ids as the web's
 * default, `rows` and `tiles` variants, as a `radiogroup` of `radio`s that say whether
 * they are checked. `cards`, `buttons` and `segments` draw the default look
 * here (NATIVE-NOTES.md).
 */
/** The props with the web's defaults filled in. */
function withDefaults(props: RadioGroupProps) {
  return {
    ...props,
    variant: props.variant ?? 'default',
    color: (props.color ?? 'primary') as ColorValue,
    size: props.size ?? 'md',
    error: props.error ?? false,
    direction: props.direction ?? 'column',
    showDescriptions: props.showDescriptions ?? true,
  };
}

/**
 * The group's laid-out width, measured only when something reads it: `descriptionsFrom`, or `columns` with a
 * long label (see `columnsAt`). `null` until the first layout.
 */
function useGroupWidth(measured: boolean) {
  const [width, setWidth] = React.useState<number | null>(null);
  const onLayout = measured ? (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width) : undefined;
  return { width, onLayout };
}

/** The options in rows of `count` equal cells; the last row is padded with empty cells so every column is as wide. */
function inRows<T>(items: readonly T[], count: number): (T | null)[][] {
  return Array.from({ length: Math.ceil(items.length / count) }, (_, row) =>
    Array.from({ length: count }, (_, place) => items[row * count + place] ?? null),
  );
}

/**
 * The layout the group's width decides: whether it is narrower than `descriptionsFrom`, and how many
 * columns `columns` draws (`null` without `columns`), with the `onLayout` that measures it when either reads it.
 */
function useWidthLayout(props: { descriptionsFrom?: number; columns?: number; options: readonly RadioOption[] }) {
  const { descriptionsFrom: from, columns: asked, options } = props;
  const { width, onLayout } = useGroupWidth(from !== undefined || (asked !== undefined && hasLongLabel(options)));
  return {
    narrow: from !== undefined && width !== null && width < from,
    columns: asked === undefined ? null : columnsAt(asked, options, width),
    onLayout,
  };
}

interface OptionsLaidOutProps {
  options: readonly RadioOption[];
  /** `null` lays the options along `direction`; a number, in rows of that many equal cells. */
  columns: number | null;
  direction: 'row' | 'column';
  gap: number;
  label?: string;
  testID?: string;
  renderOption: (option: RadioOption, index: number) => React.ReactNode;
}

/** The `radiogroup` itself: the options along the direction, or in rows of `columns` equal cells. */
function OptionsLaidOut({ options, columns, direction, gap, label, testID, renderOption }: OptionsLaidOutProps) {
  const cells = options.map((option, index) => ({ option, index }));
  return (
    <View role="radiogroup" aria-label={label} testID={testID} style={{ flexDirection: columns === null ? direction : 'column', gap }}>
      {columns === null
        ? cells.map(({ option, index }) => renderOption(option, index))
        : inRows(cells, columns).map((row, at) => (
            <View key={at} style={{ flexDirection: 'row', gap }}>
              {row.map((cell, place) => (
                <View key={cell?.option.value ?? `empty-${place}`} style={{ flex: 1, flexBasis: 0, minWidth: 0 }}>
                  {cell === null ? null : renderOption(cell.option, cell.index)}
                </View>
              ))}
            </View>
          ))}
    </View>
  );
}

/**
 * The native `RadioGroup`: the same options, values and test ids as the web's
 * default, `rows` and `tiles` variants, as a `radiogroup` of `radio`s that say whether
 * they are checked. `cards`, `buttons` and `segments` draw the default look
 * here (NATIVE-NOTES.md).
 */
export const RadioGroup = React.forwardRef<View, RadioGroupProps>(function RadioGroup(given, ref) {
  const props = withDefaults(given);
  const { options, value, onChange, label, error, helperText, showDescriptions, dataTestId } = props;
  const theme = useUiTheme();
  const fill = theme.palette[props.color] ?? theme.palette.primary;
  const look = lookFor(theme, fill, props.variant, props.color === 'neutral');
  const { narrow, columns, onLayout } = useWidthLayout(props);

  const pick = (option: RadioOption, event: GestureResponderEvent) => {
    if (option.disabled || !onChange) return;
    onChange({ target: { value: option.value }, nativeEvent: event.nativeEvent }, option.value);
  };

  const renderOption = (option: RadioOption, index: number) => (
    <Option
      key={option.value}
      option={option}
      index={index}
      chosen={option.value === value}
      noted={showDescriptions && !(narrow && option.disabled !== true)}
      look={look}
      theme={theme}
      ring={GLYPH[props.size]}
      dataTestId={dataTestId}
      onPick={pick}
      hold={tooltipHold(given)}
    />
  );

  return (
    <View
      ref={ref}
      testID={resolveTestId({ testID: props.testID, 'data-testid': props['data-testid'] }, dataTestId ?? 'radio-group')}
      style={props.style}
      onLayout={onLayout}
    >
      <Line error={error} theme={theme} testID={testId(dataTestId, 'label')} below={false}>{label}</Line>
      <OptionsLaidOut
        options={options}
        columns={columns}
        direction={props.direction}
        gap={look.gap}
        label={props['aria-label'] ?? label}
        testID={testId(dataTestId, 'group')}
        renderOption={renderOption}
      />
      <Line error={error} theme={theme} testID={testId(dataTestId, 'helper-text')} below>{helperText}</Line>
    </View>
  );
});

(RadioGroup as PressOperated).changesByPress = true;
(RadioGroup as TooltipHoldRuled).takesTooltipHold = true;
RadioGroup.displayName = 'RadioGroup';
(RadioGroup as InlineLevel).inlineLevel = false;
