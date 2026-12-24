/**
 * Two of the three tabs inside the "Exibir" panel, on the native renderer:
 * Ordenar and Exibição (the web's are `data-views-display-tabs.tsx`). What
 * they offer and how they word it is `data-views-display.core.ts`, shared.
 */
import * as React from "react";
import { Pressable } from "react-native";

import { useDataViewsCopy } from "./data-views-copy-context";
import {
  availableLayouts,
  densityTiles,
  directionLabels,
  LAYOUT_TILE_LABELS,
  type DensityTile,
} from "./data-views-display.core";
import { DENSITY_PREVIEW_GAP } from "./data-views-display.metrics";
import { BoardGlyph, ColumnsGlyph, GridGlyph, ListGlyph, RowsGlyph, TableGlyph } from "./data-views-glyphs.native";
import { useDataViewsLayout } from "./data-views-layout-context.native";
import type { DataViewsLayout } from "./data-views-types";
import { Icon } from "../../../icons/Icon.native";
import ArrowDownwardRounded from "../../../icons/glyphs/ArrowDownwardRounded";
import ArrowUpwardRounded from "../../../icons/glyphs/ArrowUpwardRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import { useBreakpointDown } from "../../../provider/use-breakpoint.native";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import type { SortFieldDefinition } from "../../layout/ContentToolbar/ContentToolbar.types";
import { Box } from "../../layout/Box/Box.native";
import { MENU_ITEM_MIN_HEIGHT } from "../../navigation/DropdownMenu/DropdownMenu.metrics";
import { Text } from "../../typography/Text/Text.native";

/**
 * The 6 px dot: in the accent when on (the active sort, unsaved changes), else
 * the body ink at the disabled alpha. Named when it says something by itself.
 */
export function Dot({ on, testID, label }: { on: boolean; testID?: string; label?: string }): React.JSX.Element {
  const theme = useUiTheme();
  const size = 6 * theme.density.factor;
  return (
    <Box
      testID={testID}
      aria-label={label}
      role={label ? "img" : undefined}
      width={size}
      height={size}
      radius="full"
      {...(on ? { bg: "primary" as const } : { tint: { color: "text" as const, alpha: 0.26 } })}
    />
  );
}
(Dot as InlineLevel).inlineLevel = true;

/** A tab's small heading over a group of tiles or rows; a muted one (a hint) sits lower, never faded (3.7:1). */
export function TabHeading({ children, muted }: { children: React.ReactNode; muted?: boolean }): React.JSX.Element {
  return (
    <Box px={0.5} pt={muted ? 0.5 : 0}>
      <Text variant="caption" color="secondary" fade={false}>
        {children}
      </Text>
    </Box>
  );
}
(TabHeading as InlineLevel).inlineLevel = false;

/**
 * The chosen tile's wash. A primary label on the grey `selected` ground is 2.7:1 at night; on this
 * wash, drawn `onTint`, it holds 4.5:1 in both modes (FUT-7938 F42 sweep).
 */
export const TILE_ACTIVE_TINT = { color: "primary", alpha: 0.12 } as const;

/** A picker tile: a glyph over its label, in the accent when it is the choice. */
export function Tile({
  active,
  label,
  onPress,
  testID,
  children,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  testID: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Box flex={1} minWidth={0}>
      <Pressable
        role="button"
        aria-pressed={active}
        accessibilityState={{ selected: active }}
        testID={testID}
        onPress={onPress}
      >
        {({ pressed }) => (
          <Box
            align="center"
            gap={0.75}
            p={1.25}
            radius="md"
            bordered
            borderColor={active ? "primary" : "divider"}
            {...(active && !pressed
              ? { tint: TILE_ACTIVE_TINT }
              : { bg: pressed ? ("hover" as const) : ("transparent" as const) })}
          >
            {children}
            <Text
              size={12}
              weight={active ? "semibold" : "normal"}
              color={active ? "primary" : "secondary"}
              ink={active ? "onTint" : "main"}
              align="center"
            >
              {label}
            </Text>
          </Box>
        )}
      </Pressable>
    </Box>
  );
}
(Tile as InlineLevel).inlineLevel = false;

/** One sort field: a dot and its label, in the accent when it is the active sort. */
function SortFieldRow({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  testID: string;
}): React.JSX.Element {
  return (
    <Pressable
      role="button"
      aria-selected={active}
      accessibilityState={{ selected: active }}
      testID={testID}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Box
          direction="row"
          align="center"
          gap={1}
          px={1}
          minHeight={MENU_ITEM_MIN_HEIGHT.md}
          radius="md"
          bg={pressed ? "hover" : "transparent"}
        >
          <Dot on={active} />
          <Box flex={1} minWidth={0}>
            <Text size={13} weight={active ? "semibold" : "normal"} color={active ? "primary" : "neutral"} ink="onTint">
              {label}
            </Text>
          </Box>
        </Box>
      )}
    </Pressable>
  );
}

interface SortTabProps {
  fields: SortFieldDefinition[];
  activeField: string;
  activeOrder: "asc" | "desc";
  onChange: (field: string, order: "asc" | "desc") => void;
  /** Per-field value kind, so the direction can be phrased in its own terms. */
  sortKinds?: Record<string, string>;
  testIdPrefix: string;
}

/** Direction first (two tiles), then the field list: the order they are decided in. */
export function SortTab({
  fields,
  activeField,
  activeOrder,
  onChange,
  sortKinds,
  testIdPrefix,
}: SortTabProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const [ascLabel, descLabel] = directionLabels(sortKinds?.[activeField]);
  return (
    <Box p={1}>
      <TabHeading>{copy.display.direction}</TabHeading>
      <Box direction="row" gap={0.75} mb={1.5} mt={0.5}>
        {(["asc", "desc"] as const).map((direction, index) => (
          <Tile
            key={direction}
            active={activeOrder === direction}
            label={index === 0 ? ascLabel : descLabel}
            onPress={() => onChange(activeField || fields[0]?.value || "", direction)}
            testID={`${testIdPrefix}-sort-dir-${direction}`}
          >
            <Icon
              glyph={direction === "asc" ? ArrowUpwardRounded : ArrowDownwardRounded}
              size="sm"
              color={activeOrder === direction ? "primary" : "secondary"}
            />
          </Tile>
        ))}
      </Box>
      <TabHeading>{copy.display.fieldHeading}</TabHeading>
      {fields.map((field) => (
        <SortFieldRow
          key={field.value}
          label={field.label}
          active={field.value === activeField}
          onPress={() => onChange(field.value, activeOrder)}
          testID={`${testIdPrefix}-sort-field-${field.value}`}
        />
      ))}
    </Box>
  );
}
(SortTab as InlineLevel).inlineLevel = false;

/** The preview for one density tile, in the terms that layout's density is in. */
function densityGlyph(layout: DataViewsLayout, tile: DensityTile, active: boolean): React.JSX.Element {
  if (layout === "cards") return <GridGlyph n={tile.columns} active={active} />;
  // A wider column means FEWER of them across the same board.
  if (layout === "board") return <ColumnsGlyph n={tile.columns} active={active} />;
  return <RowsGlyph gap={DENSITY_PREVIEW_GAP[tile.value]} active={active} />;
}

/** The glyph for a layout tile. */
function layoutGlyph(layout: DataViewsLayout, active: boolean): React.JSX.Element {
  if (layout === "table") return <TableGlyph active={active} />;
  if (layout === "list") return <ListGlyph active={active} />;
  if (layout === "cards") return <GridGlyph active={active} />;
  return <BoardGlyph active={active} />;
}

/**
 * The three density tiles, or, on a phone over the card grid, the line saying
 * why there are none: the grid is one column there, so all three would draw
 * one card per row.
 */
function DensityTiles({ testIdPrefix }: { testIdPrefix: string }): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { layout, density, setDensity } = useDataViewsLayout();
  const isOneColumn = useBreakpointDown("sm");
  if (layout === "cards" && isOneColumn) {
    return <TabHeading muted>{copy.display.densityUnavailableNarrow}</TabHeading>;
  }
  return (
    <Box direction="row" gap={0.75} mt={0.5}>
      {densityTiles(layout, copy).map((tile) => (
        <Tile
          key={tile.value}
          active={density === tile.value}
          label={tile.label}
          onPress={() => setDensity(tile.value)}
          testID={`${testIdPrefix}-density-${tile.value}`}
        >
          {densityGlyph(layout, tile, density === tile.value)}
        </Tile>
      ))}
    </Box>
  );
}

/** Rows of `size` tiles: the web's grid, two across when four layouts are offered. */
function rowsOf<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}

/**
 * Format and density, both shown as PREVIEWS rather than words. A layout this
 * table cannot render is not offered, and the panel says why rather than
 * leaving a gap.
 */
export function DisplayTab({ testIdPrefix }: { testIdPrefix: string }): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { layout, setLayout, canUseCards, canUseList, canUseBoard } = useDataViewsLayout();
  const available = availableLayouts({ canUseList, canUseCards, canUseBoard });
  return (
    <Box p={1}>
      <TabHeading>{copy.display.formatHeading}</TabHeading>
      <Box gap={0.75} mt={0.5}>
        {rowsOf(available, available.length > 3 ? 2 : available.length).map((row) => (
          <Box key={row.join("-")} direction="row" gap={0.75}>
            {row.map((value) => (
              <Tile
                key={value}
                active={layout === value}
                label={LAYOUT_TILE_LABELS[value]}
                onPress={() => setLayout(value)}
                testID={`${testIdPrefix}-layout-${value}`}
              >
                {layoutGlyph(value, layout === value)}
              </Tile>
            ))}
          </Box>
        ))}
      </Box>
      <Box py={1}>
        <TabHeading muted>{copy.display.layoutHints[layout]}</TabHeading>
      </Box>
      <TabHeading>{copy.display.densityHeadings[layout]}</TabHeading>
      <DensityTiles testIdPrefix={testIdPrefix} />
      {canUseBoard ? null : (
        <Box pt={0.75}>
          <TabHeading muted>{copy.display.boardUnavailable}</TabHeading>
        </Box>
      )}
    </Box>
  );
}
(DisplayTab as InlineLevel).inlineLevel = false;
