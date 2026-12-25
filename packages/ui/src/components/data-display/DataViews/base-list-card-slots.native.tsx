import * as React from "react";
import { Pressable } from "react-native";

import { Checkbox } from "../../form/Checkbox/index.native";
import { Box } from "../../layout/Box/index.native";
import { Text } from "../../typography/Text/index.native";
import { Icon } from "../../../icons/Icon.native";
import { tapReach } from "../../../platform/tap-reach";
import { DescriptionItem, type DescriptionItemProps } from "../DescriptionItem/index.native";

import { useDataViewsCopy } from "./data-views-copy-context";
import { DragHandle, type useDragItem } from "./data-views-drag.native";
import type { ListCardCellConfig } from "./list-card-cells.core";

/*
 * THE ROW'S SLOTS, NATIVE: the same parts as `base-list-card-slots.tsx` and
 * `base-list-card-gutters.tsx`, on `Box`, `Text`, `Icon`, `Checkbox` and
 * `DescriptionItem`. Every colour is a colour prop (`color="neutral"` is the
 * web's `text.secondary`), never a colour in `style`. Hover does not exist on
 * a touch screen, so the actions are always shown (NATIVE-NOTES.md).
 */

/** The web's chevron and glyph size (`fontSize="small"`). */
const GLYPH = 20;

/** The title (bold, one line) over its subtitle. */
export function ListCardCaption({
  title,
  subtitle,
  scale,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  scale: number;
}): React.JSX.Element {
  return (
    <Box direction="column" minWidth={0}>
      {title != null && (
        <Text variant="heading" size={14.4 * scale} weight="bold" truncate>
          {title}
        </Text>
      )}
      {subtitle != null && (
        <Text variant="caption" size={12 * scale} color="neutral" truncate>
          {subtitle}
        </Text>
      )}
    </Box>
  );
}

/** One rule between two columns: the web's `|` in `text.disabled` at half strength. */
function MetaRule({ scale }: { scale: number }): React.JSX.Element {
  return (
    <Box aria-hidden opacity={0.5}>
      <Text size={14 * scale} color="neutral">
        |
      </Text>
    </Box>
  );
}

/** The labelled pairs, spaced evenly, a rule between each two and, before a value, one after the last. */
export function ListCardMeta({
  meta,
  metaSlot,
  trailingRule,
  scale,
}: {
  meta?: readonly DescriptionItemProps[];
  metaSlot?: React.ReactNode;
  trailingRule: boolean;
  scale: number;
}): React.JSX.Element {
  const items = meta ?? [];
  return (
    <Box direction="row" align="center" justify="evenly" gap={1} grow={1}>
      {items.map((item, index) => (
        <React.Fragment key={`${item.label}-${index}`}>
          {index > 0 && <MetaRule scale={scale} />}
          <Box align="center" justify="center" shrink={0}>
            <DescriptionItem orientation="vertical" align="center" {...item} />
          </Box>
        </React.Fragment>
      ))}
      {metaSlot}
      {trailingRule && items.length > 0 && <MetaRule scale={scale} />}
    </Box>
  );
}

/** The number the row is about: tabular figures, one line, never truncated. */
export function ListCardValue({ value, scale }: { value: React.ReactNode; scale: number }): React.JSX.Element {
  return (
    <Text size={14 * scale} weight="medium" tabularNums noWrap align="end">
      {value}
    </Text>
  );
}

/** The inline actions, the menu and, on a row that opens something, the "this opens" chevron. */
export function ListCardActions({
  actions,
  menu,
  opens,
  slot,
}: {
  actions?: React.ReactNode;
  menu?: React.ReactNode;
  opens: boolean;
  slot: (name: string) => string | undefined;
}): React.JSX.Element | null {
  if (actions == null && menu == null && !opens) return null;
  return (
    <Box direction="row" align="center" gap={0.5}>
      {actions != null && (
        <Box direction="row" align="center" gap={0.5} testID={slot("actions")}>
          {actions}
        </Box>
      )}
      {menu != null && <Box testID={slot("menu")}>{menu}</Box>}
      {opens && (
        <Box aria-hidden pointerEvents="none" testID={slot("open")}>
          <Icon name="ChevronRight" size={GLYPH} color="neutral" />
        </Box>
      )}
    </Box>
  );
}

/**
 * The disclosure chevron: one glyph turned 90° when open, a press of its own
 * (the row's press opens the record, which is not the same act as peeking at
 * its detail). The press reaches out from the glyph to the shared tap floor.
 */
export function DiscloseSlot({
  expanded,
  onToggle,
  controls,
  testId,
}: {
  expanded: boolean;
  onToggle: () => void;
  /** The body's `nativeID`, for `aria-controls`. */
  controls: string;
  testId?: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Pressable
      role="button"
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      aria-label={expanded ? copy.selection.collapseRow : copy.selection.expandRow}
      hitSlop={tapReach(GLYPH)}
      onPress={onToggle}
      testID={testId}
    >
      {/* synapsys:override=every-screen-is-only-12-apps-ui-no-sx reason="inside the @12-apps/ui library's own native primitives, not a screen: a rotation no Box prop expresses, as base-card.native's Animated style does" */}
      <Icon name="ChevronRight" size={GLYPH} color="neutral" style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }} />
    </Pressable>
  );
}

/** The grip, when the row drags. */
export function DragSlot({ drag, testId }: { drag: ReturnType<typeof useDragItem>; testId?: string }): React.JSX.Element | null {
  if (!drag.draggable) return null;
  return <DragHandle handleProps={drag.handleProps} gated={drag.handleProps !== undefined} testId={testId} />;
}

/** The select checkbox, a press of its own. */
export function SelectSlot({
  selected,
  onToggleSelect,
  testId,
}: {
  selected: boolean;
  onToggleSelect?: () => void;
  testId?: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Checkbox
      checked={selected}
      onChange={() => onToggleSelect?.()}
      size="small"
      testID={testId}
      aria-label={copy.selection.selectRow}
    />
  );
}


/** One configured cell: its primary line over its secondary, both one line, as `list-card-cells.tsx` draws them. */
export function Cell({
  config,
  row,
  scale,
}: {
  config: ListCardCellConfig<never>;
  row: Record<string, unknown>;
  scale: number;
}): React.JSX.Element {
  const align = config.align ?? "start";
  const read = config as unknown as ListCardCellConfig<Record<string, unknown>>;
  const secondary = read.secondary?.(row);
  const numeric = align === "end";
  return (
    <Box direction="column" align={align} justify="center" minWidth={0} testID={`cell-${config.id}`}>
      <Text size={14 * scale} weight={config.strong === true ? "bold" : "semibold"} tabularNums={numeric} align={align} truncate>
        {read.primary(row)}
      </Text>
      {secondary != null && (
        <Text size={12.5 * scale} color="neutral" tabularNums={numeric} align={align} truncate>
          {secondary}
        </Text>
      )}
    </Box>
  );
}
