/**
 * THE ONE-TAP WINDOWS ABOVE A RANGE'S `De`/`Até` FIELDS, on the native
 * renderer (the web's is `data-views-preset-chips.tsx`).
 *
 * The same question as the web's: equal parts on ONE line where the row holds
 * them (ADR 0190), a select where it does not; tapping the active part clears
 * it. The row and each label are measured by their own layout; before the
 * first layout the row counts as fitting (`presetsFitOneLine`), as on the web.
 */
import * as React from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Pressable } from 'react-native';

import { EN_US_DATA_VIEWS_COPY } from '../../../en-US.data-display';
import { useDataViewsCopy } from './data-views-copy-context';
import { presetsFitOneLine } from './data-views-preset-fit';
import { isPresetActive, resolvePreset } from './data-views-range-presets';
import type { RangePreset, RangeValue } from './data-views-types';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { NativeSelect } from '../../form/NativeSelect/index.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The parts' gap, in spacing units: the web's `gap: 0.75`. */
const PRESET_GAP = 0.75;

/**
 * The chip's face: the label in its pill, drawn the same in the row and in the
 * measuring copy. The active one sits on the brand's solid step, whose ink
 * holds 4.5:1 (primary on the selected tint read 3.75:1 by day, FUT-9056);
 * its border and padding are the inactive one's, so the fit is measured alike.
 */
function ChipFace({ label, active, pressed }: { label: string; active: boolean; pressed: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Box
      direction="row"
      align="center"
      justify="center"
      minHeight={fieldHeightPx(theme.fieldHeight)}
      px={1.25}
      radius="full"
      bordered
      borderColor={active ? 'primary' : 'divider'}
      bg={active ? 'primary' : pressed ? 'hover' : 'paper'}
      bgStep={active ? 'solid' : 'main'}
    >
      <Text size={12} weight="semibold" noWrap color={active ? 'primary' : 'secondary'} ink={active ? 'onSolid' : 'main'}>
        {label}
      </Text>
    </Box>
  );
}

/** One preset: a button that says whether it is pressed; on, a tap clears it. */
function PresetChip({
  preset,
  active,
  onSelect,
  testId,
}: {
  preset: RangePreset;
  active: boolean;
  onSelect: () => void;
  testId: string;
}): React.JSX.Element {
  return (
    <Box grow={1} shrink={1} basis={0} minWidth={0}>
      <Pressable
        role="button"
        aria-pressed={active}
        accessibilityState={{ selected: active }}
        aria-label={preset.label}
        testID={testId}
        onPress={onSelect}
      >
        {({ pressed }) => <ChipFace label={preset.label} active={active} pressed={pressed} />}
      </Pressable>
    </Box>
  );
}

/**
 * The row's own width and its widest part, from their layouts. `null` width
 * until the row is laid out (a test, the first frame): it then counts as fitting.
 */
function usePresetMeasures(count: number): {
  width: number | null;
  widest: number;
  onRow: (event: LayoutChangeEvent) => void;
  onPart: (index: number) => (event: LayoutChangeEvent) => void;
} {
  const [width, setWidth] = React.useState<number | null>(null);
  const [parts, setParts] = React.useState<readonly number[]>([]);
  const onRow = React.useCallback((event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0) setWidth(measured);
  }, []);
  const onPart = React.useCallback(
    (index: number) => (event: LayoutChangeEvent) => {
      const measured = event.nativeEvent.layout.width;
      setParts((before) => {
        if (before[index] === measured) return before;
        const next = Array.from({ length: count }, (_, at) => before[at] ?? 0);
        next[index] = measured;
        return next;
      });
    },
    [count],
  );
  return { width, widest: Math.max(0, ...parts), onRow, onPart };
}

/** The same question as a select, for a row too narrow for its parts; its label sits above it, as the web's does. */
function PresetSelect({
  presets,
  value,
  onChange,
  testId,
}: {
  presets: RangePreset[];
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  testId: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy().filters.presetSelect ?? EN_US_DATA_VIEWS_COPY.filters.presetSelect;
  const active = presets.find((preset) => isPresetActive(preset, value))?.id ?? '';
  const label = copy?.label ?? '';
  return (
    <Box gap={0.5}>
      {label ? (
        <Text size={12} weight="medium" color="secondary">
          {label}
        </Text>
      ) : null}
      <NativeSelect
        aria-label={label}
        fullWidth
        size="sm"
        value={active}
        options={[{ value: '', label: copy?.none ?? '' }, ...presets.map((preset) => ({ value: preset.id, label: preset.label }))]}
        onChange={(id) => {
          const picked = presets.find((preset) => preset.id === id);
          // "None" is the select's way of tapping the active part again.
          onChange(picked ? resolvePreset(picked) : {});
        }}
        testID={`${testId}-presets`}
      />
    </Box>
  );
}

/** Props of {@link RangePresets}: the web's. */
export interface RangePresetsProps {
  presets: RangePreset[];
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  testId: string;
}

/**
 * The preset row. Nothing when a field declares none; no outer margin, since
 * each host stacks it differently.
 */
export function RangePresets({ presets, value, onChange, testId }: RangePresetsProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const { width, widest, onRow, onPart } = usePresetMeasures(presets.length);
  if (presets.length === 0) return null;
  const fits = presetsFitOneLine(width, widest, presets.length, theme.spacing(PRESET_GAP));
  return (
    <Box minWidth={0} onLayout={onRow} testID={`${testId}-presets-room`}>
      {/* Each label at its natural width, out of sight and out of reach, for the fit; clipped to the row, so a
          line wider than the screen never widens what scrolls around it. */}
      <Box
        position="absolute"
        inset={0}
        overflow="hidden"
        aria-hidden
        pointerEvents="none"
        testID={`${testId}-presets-measures`}
      >
        <Box position="absolute" top={0} left={0} direction="row" opacity={0}>
          {presets.map((preset, index) => (
            <Box key={preset.id} onLayout={onPart(index)} testID={`${testId}-presets-measure-${preset.id}`}>
              <ChipFace label={preset.label} active={false} pressed={false} />
            </Box>
          ))}
        </Box>
      </Box>
      {fits ? (
        <Box direction="row" gap={PRESET_GAP} testID={`${testId}-presets`}>
          {presets.map((preset) => {
            const active = isPresetActive(preset, value);
            return (
              <PresetChip
                key={preset.id}
                preset={preset}
                active={active}
                onSelect={() => onChange(active ? {} : resolvePreset(preset))}
                testId={`${testId}-preset-${preset.id}`}
              />
            );
          })}
        </Box>
      ) : (
        <PresetSelect presets={presets} value={value} onChange={onChange} testId={testId} />
      )}
    </Box>
  );
}
(RangePresets as InlineLevel).inlineLevel = false;
