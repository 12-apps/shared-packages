/**
 * ONE FIELD, RENDERED INSIDE THE "MAIS" PANEL, on the native renderer (the
 * web's is `data-views-more-fields.tsx`). What the panel decides about a field
 * (whether it keeps the bar's control, whether it is applied, how to clear it)
 * is the shared `data-views-more-fields.core.ts`; this file only draws it.
 *
 * A field with one or two options renders FLAT, as a row of checkbox chips;
 * past that, or whenever it asks for a tree or a search, it is the bar's own
 * {@link PillControl}. A range is the pill's own {@link RangeBounds}.
 */
import type * as React from "react";
import { Pressable } from "react-native";

import { useDataViewsCopy } from "./data-views-copy-context";
import { PillControl } from "./data-views-category-pill.native";
import { fieldClearing, sharesBarControl, type MoreFieldProps } from "./data-views-more-fields.core";
import type { OverflowField } from "./data-views-overflow.base";
import { isQuickActive } from "./data-views-overflow-fields";
import { QuickRow } from "./data-views-quick-chip.native";
import { RangeBounds } from "./data-views-range-bounds.native";
import { isRangeSet } from "./data-views-range-values";
import type { QuickFilterConfig } from "./data-views-types";
import { Icon } from "../../../icons/Icon.native";
import type { InlineLevel } from "../../../platform/inline-level";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { fieldHeightPx } from "../../../tokens/field-height.core";
import { CHECKBOX_GLYPH, glyphSize } from "../../form/Checkbox/Checkbox.metrics";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

export type { MoreFieldProps } from "./data-views-more-fields.core";

/**
 * The panel's vertical rhythm, in the theme's spacing units: the web's
 * `MORE_SPACING` below `sm`, the widths a phone has.
 */
export const MORE_SPACING = { underGroup: 1.5, underQuick: 1.5, aboveFirst: 1.5, underHeader: 1.25 } as const;

/**
 * The tap floor of the filters' text "Limpar" buttons: an `xs` button is 32px
 * tall, under the 40px a finger needs, so they take Button's `minTapHeight`.
 */
export const CLEAR_TAP_HEIGHT = 40;

/** One option of a flat field: the whole chip is the checkbox, named "Campo: opção" as on the web. */
function OptionChip({
  label,
  name,
  checked,
  onToggle,
  testId,
}: {
  label: string;
  name: string;
  checked: boolean;
  onToggle: () => void;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    // A label wider than the panel shrinks the chip to the line and wraps, never runs out of the paper.
    <Box shrink={1} maxWidth="100%">
      <Pressable role="checkbox" aria-checked={checked} aria-label={name} testID={testId} onPress={onToggle}>
        {({ pressed }) => (
          <Box
            direction="row"
            align="center"
            gap={0.25}
            pr={1}
            minHeight={fieldHeightPx(theme.fieldHeight)}
            radius="field"
            bordered
            borderColor={checked ? "primary" : "field"}
            bg={checked ? "selected" : pressed ? "hover" : "transparent"}
          >
            <Box p={1.125}>
              <Icon
                name={checked ? CHECKBOX_GLYPH.checked : CHECKBOX_GLYPH.unchecked}
                size={glyphSize("small")}
                color={checked ? "primary" : "neutral"}
                ink={checked ? "onWash" : undefined}
              />
            </Box>
            <Box shrink={1}>
              {/* Checked, the label sits on the selected wash over the panel's raised paper: the wash ink is solved there (FUT-9056). */}
              <Text size={13} color={checked ? "primary" : "secondary"} ink={checked ? "onWash" : undefined}>
                {label}
              </Text>
            </Box>
          </Box>
        )}
      </Pressable>
    </Box>
  );
}

/** One overflowed pill: the bar's control, or its options as checkbox chips. */
function OverflowPill<T extends Record<string, unknown>>({
  field,
  values,
  onTogglePill,
  onClear,
  testIdPrefix,
}: {
  field: OverflowField<T>;
  values: string[];
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onClear: () => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const testId = `${testIdPrefix}-more-${field.id}`;
  if (field.pill && sharesBarControl(field)) {
    return (
      <PillControl
        fieldId={field.id}
        pill={field.pill}
        selected={values}
        onTogglePill={onTogglePill}
        onClearField={onClear}
        testIdPrefix={testIdPrefix}
        testId={testId}
      />
    );
  }
  return (
    <Box direction="row" wrap gap={0.75}>
      {(field.pill?.options ?? []).map((option) => {
        const checked = values.includes(option.value);
        return (
          <OptionChip
            key={option.value}
            label={option.label}
            name={`${field.label}: ${option.label}`}
            checked={checked}
            onToggle={() => onTogglePill(field.id, option.value, !checked)}
            testId={`${testId}-${option.value}`}
          />
        );
      })}
    </Box>
  );
}

/** A quick chip shed into the panel: its own row, no heading, no "Limpar". */
export function MoreQuick({
  quick,
  pills,
  onToggleQuick,
  testIdPrefix,
  last = false,
}: {
  quick: QuickFilterConfig;
  /** The panel's last field keeps no gap under it. */
  last?: boolean;
} & Pick<MoreFieldProps, "pills" | "onToggleQuick" | "testIdPrefix">): React.JSX.Element {
  return (
    <Box mb={last ? 0 : MORE_SPACING.underQuick}>
      <QuickRow
        quick={quick}
        active={isQuickActive(quick, pills)}
        onToggle={() => onToggleQuick?.(quick)}
        testIdPrefix={testIdPrefix}
      />
    </Box>
  );
}
(MoreQuick as InlineLevel).inlineLevel = false;

/** A group's control: the pill's options, or the range's bounds. */
function MoreGroupControl<T extends Record<string, unknown>>({
  field,
  pills,
  ranges,
  onTogglePill,
  onChangeRange,
  testIdPrefix,
}: { field: OverflowField<T> } & MoreFieldProps): React.JSX.Element | null {
  if (field.group === "pill") {
    return (
      <OverflowPill
        field={field}
        values={pills[field.id] ?? []}
        onTogglePill={onTogglePill}
        onClear={() => (pills[field.id] ?? []).forEach((value) => onTogglePill(field.id, value, false))}
        testIdPrefix={testIdPrefix}
      />
    );
  }
  if (!field.range) return null;
  return (
    <RangeBounds
      field={field.range}
      value={ranges[field.id] ?? {}}
      onChange={(range) => onChangeRange(field.id, range)}
      testId={`${testIdPrefix}-more-${field.id}`}
      fillRow
    />
  );
}

/** One labelled group in the panel: the field's name, "Limpar" while it is applied, then its control. */
export function MoreGroup<T extends Record<string, unknown>>({
  field,
  pills,
  ranges,
  onTogglePill,
  onChangeRange,
  testIdPrefix,
  last = false,
}: {
  field: OverflowField<T>;
  last?: boolean;
} & MoreFieldProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { applied, clear } = fieldClearing({ field, pills, ranges, onTogglePill, onChangeRange });
  return (
    <Box mb={last ? 0 : MORE_SPACING.underGroup}>
      {/* The row keeps the Limpar's floor whether or not it shows, so applying
          a field never pushes its control down (F33). */}
      <Box
        direction="row"
        align="center"
        gap={1}
        minHeight={CLEAR_TAP_HEIGHT}
        mb={MORE_SPACING.underHeader}
        dataTestId={`${testIdPrefix}-more-${field.id}-header`}
      >
        <Text size={12} color="secondary">
          {field.label}
          {field.group === "range" && isRangeSet(ranges[field.id] ?? {}) ? " •" : ""}
        </Text>
        {/* The panel's equivalent of the pill's ✕: a field applied in here is
            otherwise cleared only from the bar, behind this panel. */}
        {applied ? (
          <Box ml="auto">
            <Button
              variant="text"
              size="xs"
              minTapHeight={CLEAR_TAP_HEIGHT}
              color="primary"
              onClick={clear}
              aria-label={copy.filters.clearRange(field.label)}
              dataTestId={`${testIdPrefix}-more-${field.id}-clear`}
            >
              {copy.filters.clear}
            </Button>
          </Box>
        ) : null}
      </Box>
      <MoreGroupControl
        field={field}
        pills={pills}
        ranges={ranges}
        onTogglePill={onTogglePill}
        onChangeRange={onChangeRange}
        testIdPrefix={testIdPrefix}
      />
    </Box>
  );
}
(MoreGroup as InlineLevel).inlineLevel = false;
