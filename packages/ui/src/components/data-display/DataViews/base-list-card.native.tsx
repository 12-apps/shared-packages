import * as React from "react";
import { Animated, Platform, Pressable, type LayoutChangeEvent } from "react-native";

import { Box } from "../../layout/Box/index.native";
import { Collapsible } from "../../layout/Collapsible/index.native";
import { isOpenable } from "../../navigation/Link/Link.safe";
import { MoveInto } from "../../navigation/Link/MoveInto.native";
import type { Move } from "../../navigation/Link/useMove.native";
import type { DescriptionItemProps } from "../DescriptionItem/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { useDisclosure } from "./base-list-card-disclosure";
import { dragIdFor, metaShape, rowOpens, stackPlacement } from "./base-list-card.base";
import {
  Cell,
  DiscloseSlot,
  DragSlot,
  ListCardActions,
  ListCardCaption,
  ListCardMeta,
  ListCardValue,
  SelectSlot,
} from "./base-list-card-slots.native";
import { isActionable, isSelectable, slotTestIds, type CardSurfaceBaseProps } from "./card-surface.base";
import { CARD_SURFACE } from "./card-surface.metrics";
import { AccentBar, AttentionRing, cardSurfaceBox, useArrival } from "./card-surface.native";
import { DropIndicator, useDragItem } from "./data-views-drag.native";
import { DENSITY_ROW_PADDING, type DataViewsDensity } from "./data-views-layout.core";
import type { ListCardCellConfig } from "./list-card-cells.core";
import { ListCardGroup, railGapFor, useListScope, type ListScope } from "./list-card-group.native";
import { layoutIsOwnWidth, resolveTracks, sizedByContent, slotMode, type SlotMode } from "./list-card-tracks";

/**
 * THE "LISTA" LAYOUT'S CARD, native: the same props and the same rules as
 * `base-list-card.tsx`, less the pointer-only ones (`onContextMenu`, the
 * hover reveal of `actions`; NATIVE-NOTES.md).
 *
 * THE LIST OWNS THE COLUMNS. Inside a {@link ListCardGroup} every slot takes the
 * width the group resolves from the widest content of that slot in any row
 * (`list-card-group.native.tsx`), so the value sits on one edge down the whole
 * list. Standalone, the card is a group of one, whose empty gutters leave.
 *
 * IT ANSWERS THE LIST'S WIDTH: at `STACK_BREAK` and below the row goes
 * two-line (the title, or the first cell, on line 1; the value, or the
 * `strong` cell, under it at the right edge), and the meta pairs leave at
 * `META_BREAK`, as on the web.
 */
export interface BaseListCardProps extends CardSurfaceBaseProps {
  /** A marker: avatar, thumbnail or status glyph. */
  leading?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Middle columns as labelled pairs; the first thing to leave as the row narrows. */
  meta?: DescriptionItemProps[];
  /** Escape hatch for a middle section these pairs cannot express. */
  metaSlot?: React.ReactNode;
  /** The number this row is about: its own rail, tabular figures, never truncated. */
  value?: React.ReactNode;
  /** Inline actions. Always shown: a touch screen has no hover to reveal them on. */
  actions?: React.ReactNode;
  /** Accepted for the web's sake; native actions are always visible. */
  actionsAlwaysVisible?: boolean;
  /** The overflow menu, pinned to the end. */
  menu?: React.ReactNode;
  /** The expandable body. Absent, the row draws no disclosure chevron. */
  children?: React.ReactNode;
  defaultExpanded?: boolean;
  /** Open state, when the list owns it (with `onExpandedChange`). */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onToggleSelect?: () => void;
  density?: DataViewsDensity;
  /** Size multiplier on top of `density`: type, padding and glyph sizes grow with it. */
  scale?: number;
  /** Flush style: a bottom rule instead of an outline. */
  divider?: boolean;
  dragId?: string | number;
  /** The record the list's cell config reads. Required only when cells are configured. */
  row?: Record<string, unknown>;
  /** A cell config for a STANDALONE card; inside a group the list's config wins. */
  cells?: readonly ListCardCellConfig<never>[];
}

/**
 * On a device, a row whose overflow is not `hidden` lets Yoga lay a child out
 * at its own width, so the slot's content reports how wide it wants to be
 * rather than how wide the track already is. react-native-web measures the
 * DOM box, where `hidden` is what keeps a squeezed slot inside its track. Only
 * a slot that is measuring takes it: a held or stretched one clips.
 */
// synapsys:override=every-screen-is-only-12-apps-ui-no-sx reason="inside the @12-apps/ui library's own native primitives, not a screen: an overflow mode Box does not offer, needed to measure content"
const MEASURE_STYLE = Platform.OS === "web" ? undefined : ({ overflow: "scroll" } as const);

/** How the slot's content box sits in its track, per {@link SlotMode}; `track` is a slot whose width does not depend on its content. */
const INNER = {
  track: { direction: "row", grow: 1, minWidth: 0 },
  measure: { direction: "row", shrink: 0 },
  squeezed: { direction: "column", align: "stretch", shrink: 1, minWidth: 0 },
  fill: { direction: "row", grow: 1, minWidth: 0 },
} as const;

/**
 * A content-sized slot's mode, and its `onLayout`: a layout is the content's
 * own width only when the box was free to take it (see {@link slotMode}).
 */
function useSlotMeasure(spec: string | null, width: number, onMeasure: (width: number) => void) {
  const content = sizedByContent(spec);
  const [own, setOwn] = React.useState<number | null>(null);
  const mode: SlotMode | "track" = content ? slotMode(spec as string, width, own) : "track";
  const onLayout = content
    ? (event: LayoutChangeEvent) => {
        const measured = event.nativeEvent.layout.width;
        if (!layoutIsOwnWidth(mode as SlotMode, measured, width)) return;
        setOwn(measured);
        onMeasure(measured);
      }
    : undefined;
  return { mode, onLayout };
}

/** One slot in its track: the resolved width and gap, and, for a content-sized track, its content's own width reported. */
function TrackSlot({
  spec,
  width,
  gap,
  end,
  onMeasure,
  testID,
  children,
}: {
  spec: string | null;
  width: number;
  gap: number;
  end?: boolean;
  onMeasure: (width: number) => void;
  testID?: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { mode, onLayout } = useSlotMeasure(spec, width, onMeasure);
  return (
    <Box
      direction="row"
      align="center"
      justify={end === true ? "end" : "start"}
      width={width}
      shrink={0}
      ml={gap / 8}
      overflow="hidden"
      style={mode === "measure" ? MEASURE_STYLE : undefined}
      testID={testID}
    >
      <Box align="center" {...INNER[mode]} onLayout={onLayout} testID={testID == null ? undefined : `${testID}-content`}>
        {children}
      </Box>
    </Box>
  );
}

/** Whether a card's `href` leaves the app: it names a scheme. */
const goesOutside = (href: string): boolean => /^[a-z][a-z0-9+.-]*:/i.test(href);

/** Everything the row derives from its props and its list before it renders. */
function useRowShell(card: BaseListCardProps, scope: ListScope) {
  const actionable = isActionable(card.state);
  const drag = useDragItem(dragIdFor(card, actionable));
  return {
    actionable,
    drag,
    selectable: isSelectable(card),
    slot: slotTestIds(card.testId),
    scale: card.scale ?? 1,
    pad: 1,
    padY: DENSITY_ROW_PADDING[scope.density],
    acts: card.onClick != null && card.href == null && actionable,
    arrival: useArrival(card.emphasis),
    disclosure: useDisclosure(card),
    // A card that navigates does so with its press, through the host's navigator.
    move: React.useRef<Move>(null),
  };
}
type RowShell = ReturnType<typeof useRowShell>;

/** The row's slots in track order: the three gutters, the marker, the middle, the actions. */
function rowSlots(card: BaseListCardProps, shell: RowShell, scope: ListScope, opens: boolean): React.ReactNode[] {
  const { disclosure, slot, scale } = shell;
  const head = [
    disclosure.expandable ? (
      <DiscloseSlot expanded={disclosure.expanded} onToggle={disclosure.toggle} controls={disclosure.regionId} testId={slot("disclose")} />
    ) : null,
    <DragSlot drag={shell.drag} testId={slot("drag")} />,
    shell.selectable ? <SelectSlot selected={card.selected ?? false} onToggleSelect={card.onToggleSelect} testId={slot("checkbox")} /> : null,
    card.leading,
  ];
  const tail = <ListCardActions actions={card.actions} menu={card.menu} opens={opens} slot={slot} />;
  if (scope.cells != null && card.row != null) {
    const row = card.row;
    return [...head, ...scope.cells.map((config) => <Cell config={config} row={row} scale={scale} />), tail];
  }
  const meta = metaShape(card);
  return [
    ...head,
    <ListCardCaption title={card.title} subtitle={card.subtitle} scale={scale} />,
    meta.present && !scope.band.metaHidden ? (
      <ListCardMeta meta={card.meta} metaSlot={card.metaSlot} trailingRule={card.value != null} scale={scale} />
    ) : null,
    card.value != null ? (
      <Box testID={slot("value")}>
        <ListCardValue value={card.value} scale={scale} />
      </Box>
    ) : null,
    tail,
  ];
}

/** The one-line row: every slot in the list's tracks. */
function TrackedLine({ card, shell, scope, slots }: { card: BaseListCardProps; shell: RowShell; scope: ListScope; slots: React.ReactNode[] }): React.JSX.Element {
  const rowKey = React.useId();
  const [width, setWidth] = React.useState(0);
  const { report, forget } = scope;
  React.useEffect(() => () => forget(rowKey), [forget, rowKey]);
  const gap = railGapFor(scope.band);
  const resolved = resolveTracks(
    slots.map((_, index) => ({
      spec: scope.tracks[index] ?? null,
      measure: scope.measures[index] ?? 0,
      droppable: scope.droppable[index] === true,
    })),
    width,
    gap,
  );
  const named = !(scope.cells != null && card.row != null);
  // The web pulls the value back over the gap after the meta cluster's closing
  // rule, so the rule sits as far from the value as from the last pair.
  const flush = named && metaShape(card).present && card.value != null && !scope.band.metaHidden;
  const valueSlot = 6;
  return (
    <Box direction="row" align="center" onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} testID={shell.slot("line")}>
      {slots.map((node, index) => {
        const extra = flush && index === valueSlot ? (resolved.gaps[index] as number) : 0;
        return (
          <TrackSlot
            key={index}
            spec={scope.tracks[index] ?? null}
            width={(resolved.shown[index] ? (resolved.widths[index] as number) : 0) + extra}
            gap={(resolved.gaps[index] as number) - extra}
            end={named && index === valueSlot}
            onMeasure={(measured) => report(rowKey, index, measured)}
            testID={shell.slot(`track-${index}`)}
          >
            {node}
          </TrackSlot>
        );
      })}
    </Box>
  );
}

/** What a stacked row shows on its two lines: the first cell (or the caption), a kept cell and the value. */
function stackedParts(card: BaseListCardProps, scope: ListScope, scale: number, expandable: boolean) {
  const cells = scope.cells != null && card.row != null ? scope.cells : null;
  const place = stackPlacement(cells, expandable);
  const cellOf = (id: string | null | undefined): React.ReactNode => {
    const config = cells?.find((cell) => cell.id === id);
    return config == null || card.row == null ? null : <Cell config={config} row={card.row} scale={scale} />;
  };
  if (cells == null) {
    const value = card.value != null && <ListCardValue value={card.value} scale={scale} />;
    return { first: <ListCardCaption title={card.title} subtitle={card.subtitle} scale={scale} />, kept: null, value, expandable: place.expandable };
  }
  return { first: cellOf(place.firstCell), kept: cellOf(place.keptCell), value: cellOf(place.valueCell), expandable: place.expandable };
}

/**
 * The two-line row at `STACK_BREAK` and below. Line 1: the checkbox, the
 * marker, the title (or first cell) and the actions. Line 2: the disclosure,
 * a kept cell, and the value (or the `strong` cell) at the right edge. The
 * grip and the meta pairs leave, as on the web.
 */
function StackedLines({ card, shell, scope, opens }: { card: BaseListCardProps; shell: RowShell; scope: ListScope; opens: boolean }): React.JSX.Element {
  const { disclosure, slot, scale } = shell;
  const parts = stackedParts(card, scope, scale, disclosure.expandable);
  const second = parts.expandable || parts.kept != null || Boolean(parts.value);
  return (
    <Box direction="column" gap={0.5} testID={slot("stacked")}>
      <Box direction="row" align="center" gap={1.5}>
        {shell.selectable && <SelectSlot selected={card.selected ?? false} onToggleSelect={card.onToggleSelect} testId={slot("checkbox")} />}
        {card.leading}
        <Box grow={1} minWidth={0}>
          {parts.first}
        </Box>
        <ListCardActions actions={card.actions} menu={card.menu} opens={opens} slot={slot} />
      </Box>
      {second && (
        <Box direction="row" align="center" gap={1.5}>
          {parts.expandable && (
            <DiscloseSlot expanded={disclosure.expanded} onToggle={disclosure.toggle} controls={disclosure.regionId} testId={slot("disclose")} />
          )}
          {parts.kept}
          <Box grow={1} minWidth={0} align="end" testID={slot("value")}>
            {parts.value}
          </Box>
        </Box>
      )}
    </Box>
  );
}

/** The expandable body: under a rule that spans the card edge to edge, opened and closed in place. */
function ExpandableBody({ shell, children }: { shell: RowShell; children: React.ReactNode }): React.JSX.Element | null {
  const { disclosure, padY, pad } = shell;
  if (!disclosure.expandable) return null;
  return (
    <Collapsible open={disclosure.expanded} keepMounted id={disclosure.regionId}>
      <Box bordered="top" borderColor="divider" mt={padY} pt={padY} mx={-pad} px={pad} testID={shell.slot("body")}>
        {children}
      </Box>
    </Collapsible>
  );
}

/** What a press does: the click handler, or a move to `href` through the host's navigator. */
function pressOf(card: BaseListCardProps, shell: RowShell): (() => void) | undefined {
  if (shell.acts) return card.onClick;
  const href = card.href;
  if (href == null || !shell.actionable) return undefined;
  const external = goesOutside(href);
  return isOpenable(href, { external }) ? () => shell.move.current?.(href, external) : undefined;
}

/** The row's tile: the card surface (or a divider line), its marks, its line or lines, and the body. */
function RowTile({ card, shell, scope, opens }: { card: BaseListCardProps; shell: RowShell; scope: ListScope; opens: boolean }): React.JSX.Element {
  const { scale, slot, drag } = shell;
  const { color = "primary", emphasis = "none" } = card;
  const divider = card.divider === true;
  const radius = divider ? 0 : CARD_SURFACE.radius * scale;
  const surface = divider
    ? { bordered: "bottom" as const, borderColor: "divider" as const }
    : cardSurfaceBox({ ...card, selectable: shell.selectable, state: drag.dragging ? "disabled" : card.state });
  return (
    <Box position="relative" direction="column" px={shell.pad * scale} py={shell.padY * scale} radius={radius} {...surface}>
      {emphasis !== "none" && <AccentBar color={color} scale={scale} testID={slot("accent")} />}
      {emphasis === "attention" && <AttentionRing color={color} radius={radius} testID={slot("ring")} />}
      {drag.dropEdge != null && <DropIndicator edge={drag.dropEdge} />}
      {scope.band.stack ? (
        <StackedLines card={card} shell={shell} scope={scope} opens={opens} />
      ) : (
        <TrackedLine card={card} shell={shell} scope={scope} slots={rowSlots(card, shell, scope, opens)} />
      )}
      <ExpandableBody shell={shell}>{card.children}</ExpandableBody>
    </Box>
  );
}

function ListRow({ card, scope }: { card: BaseListCardProps; scope: ListScope }): React.JSX.Element {
  const shell = useRowShell(card, scope);
  const { drag } = shell;
  const configured = scope.cells != null && card.row != null;
  const opens = rowOpens(card, shell, configured, shell.disclosure.expandable);
  const tile = <RowTile card={card} shell={shell} scope={scope} opens={opens} />;
  const press = pressOf(card, shell);
  const a11y = { "aria-label": card["aria-label"], "aria-disabled": shell.actionable ? undefined : true };
  return (
    // synapsys:override=every-screen-is-only-12-apps-ui-no-sx reason="inside the @12-apps/ui library's own native primitives, not a screen: the arrival animation, as base-card.native draws it"
    <Animated.View style={{ opacity: shell.arrival.opacity, transform: shell.arrival.transform }}>
      {card.href != null && <MoveInto external={goesOutside(card.href)} into={shell.move} />}
      {press ? (
        <Pressable role={card.href != null && !shell.acts ? "link" : "button"} onPress={press} testID={card.testId} {...a11y} {...drag.itemProps}>
          {tile}
        </Pressable>
      ) : (
        <Box testID={card.testId} {...a11y} {...drag.itemProps}>
          {tile}
        </Box>
      )}
    </Animated.View>
  );
}

/**
 * The native list row. In a {@link ListCardGroup} it takes the list's tracks;
 * alone it is a group of one, which holds no gutter open and counts its own
 * meta pairs, as the web's standalone row does.
 */
export function BaseListCard(props: BaseListCardProps): React.JSX.Element {
  const scope = useListScope();
  if (scope != null) return <ListRow card={props} scope={scope} />;
  return (
    <ListCardGroup reserveGutters={false} cells={props.cells} metaColumns={metaShape(props).columns} density={props.density}>
      <BaseListCard {...props} />
    </ListCardGroup>
  );
}

/** A row is a block: it takes its own line in an inline form, as the web's `div` does. */
(BaseListCard as InlineLevel).inlineLevel = false;
