/**
 * The Colunas tab of the "Exibir" panel, on the native renderer (the web's is
 * `data-views-columns-tab.tsx`). Visibility AND order in one list: hiding a
 * column is deciding not to read it, moving one is deciding what to read
 * first. The web's drag grip is left out here: the arrows are the touch path,
 * and they are always shown, since a finger has no hover to reveal them
 * (NATIVE-NOTES.md).
 */
import * as React from "react";
import { Pressable } from "react-native";

import type { HideableColumn } from "./data-views-columns.core";
import { useDataViewsCopy } from "./data-views-copy-context";
import { moved } from "./data-views-display.core";
import { Icon } from "../../../icons/Icon.native";
import ArrowDownwardRounded from "../../../icons/glyphs/ArrowDownwardRounded";
import ArrowUpwardRounded from "../../../icons/glyphs/ArrowUpwardRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import {
  CHECKBOX_GLYPH,
  glyphSize,
} from "../../form/Checkbox/Checkbox.metrics";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

export interface ColumnsTabProps {
  columns: HideableColumn[];
  /** Every column id in the CURRENT order (including non-hideable ones). */
  order: string[];
  visibleColumns: string[];
  onToggle: (id: string, visible: boolean) => void;
  onReorder: (order: string[]) => void;
  onShowAll: () => void;
  onReset: () => void;
  testIdPrefix: string;
}

/** A borderless text action, for the two column resets. */
function LinkButton({
  label,
  onPress,
  testID,
  muted,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  muted?: boolean;
}): React.JSX.Element {
  return (
    <Pressable role="button" testID={testID} onPress={onPress} hitSlop={8}>
      {({ pressed }) => (
        <Text
          size={12}
          color={muted ? "secondary" : "primary"}
          underline={pressed}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** One of the two reorder arrows. */
function MoveButton({
  label,
  onPress,
  up,
}: {
  label: string;
  onPress: () => void;
  up?: boolean;
}): React.JSX.Element {
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} hitSlop={6}>
      {({ pressed }) => (
        <Box p={0.75} radius="sm" bg={pressed ? "selected" : "transparent"}>
          <Icon
            glyph={up ? ArrowUpwardRounded : ArrowDownwardRounded}
            size={16}
            color="secondary"
          />
        </Box>
      )}
    </Pressable>
  );
}

/** One column: the checkbox row (pressed anywhere, as the web's label is) and its move arrows. */
function ColumnRow({
  column,
  visible,
  onToggle,
  onMove,
  testIdPrefix,
}: {
  column: HideableColumn;
  visible: boolean;
  onToggle: (id: string, visible: boolean) => void;
  onMove: (delta: number) => void;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box
      direction="row"
      align="center"
      gap={0.5}
      px={0.75}
      testID={`${testIdPrefix}-column-row-${column.id}`}
    >
      <Box flex={1} minWidth={0}>
        <Pressable
          role="checkbox"
          aria-checked={visible}
          aria-label={column.label}
          testID={`${testIdPrefix}-column-toggle-${column.id}`}
          onPress={() => onToggle(column.id, !visible)}
        >
          {({ pressed }) => (
            <Box
              direction="row"
              align="center"
              gap={0.5}
              radius="md"
              bg={pressed ? "hover" : "transparent"}
            >
              <Box p={1.125}>
                <Icon
                  name={
                    visible ? CHECKBOX_GLYPH.checked : CHECKBOX_GLYPH.unchecked
                  }
                  size={glyphSize("small")}
                  color={visible ? "primary" : "neutral"}
                />
              </Box>
              <Box flex={1} minWidth={0}>
                <Text
                  variant="caption"
                  color={visible ? "neutral" : "secondary"}
                  fade={!visible}
                >
                  {column.label}
                </Text>
              </Box>
            </Box>
          )}
        </Pressable>
      </Box>
      <Box direction="row">
        <MoveButton
          label={copy.columns.moveUp(column.label)}
          onPress={() => onMove(-1)}
          up
        />
        <MoveButton
          label={copy.columns.moveDown(column.label)}
          onPress={() => onMove(1)}
        />
      </Box>
    </Box>
  );
}

/** The count of visible hideable columns, the two resets, then one row per column in the current order. */
export function ColumnsTab({
  columns,
  order,
  visibleColumns,
  onToggle,
  onReorder,
  onShowAll,
  onReset,
  testIdPrefix,
}: ColumnsTabProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const byId = new Map(columns.map((column) => [column.id, column]));
  const ordered = order
    .map((id) => byId.get(id))
    .filter((column): column is HideableColumn => Boolean(column));
  const visibleHideableCount = visibleColumns.filter((id) =>
    byId.has(id),
  ).length;
  return (
    <Box>
      <Box
        direction="row"
        align="center"
        justify="between"
        gap={1}
        px={1.5}
        py={1}
      >
        <Box flex={1} minWidth={0}>
          <Text
            variant="caption"
            color="secondary"
            fade={false}
            testID={`${testIdPrefix}-columns-count`}
          >
            {copy.columns.visibleCount(visibleHideableCount, columns.length)}
          </Text>
        </Box>
        <Box direction="row" gap={1.5}>
          <LinkButton
            label={copy.columns.showAll}
            onPress={onShowAll}
            testID={`${testIdPrefix}-columns-show-all`}
          />
          <LinkButton
            label={copy.columns.reset}
            onPress={onReset}
            testID={`${testIdPrefix}-columns-reset`}
            muted
          />
        </Box>
      </Box>
      <Box px={0.75} pb={0.75}>
        {ordered.map((column) => (
          <ColumnRow
            key={column.id}
            column={column}
            visible={visibleColumns.includes(column.id)}
            onToggle={onToggle}
            onMove={(delta) => onReorder(moved(order, column.id, delta))}
            testIdPrefix={testIdPrefix}
          />
        ))}
      </Box>
    </Box>
  );
}
(ColumnsTab as InlineLevel).inlineLevel = false;
