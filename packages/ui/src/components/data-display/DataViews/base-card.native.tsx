import * as React from "react";
import { Animated, Pressable } from "react-native";

import { Checkbox } from "../../form/Checkbox/index.native";
import { Box } from "../../layout/Box/index.native";
import { Text } from "../../typography/Text/index.native";
import type { InlineLevel } from "../../../platform/inline-level";
import { TEXT_SIZES } from "../../typography/Text/Text.metrics";

import type { BaseCardOwnProps } from "./base-card.base";
import { contentGaps } from "./base-card.layout";
import { isActionable, isSelectable, slotTestIds, type CardSurfaceBaseProps } from "./card-surface.base";
import { BASE_CARD, CARD_SURFACE } from "./card-surface.metrics";
import { AccentBar, AttentionRing, cardSurfaceBox, useArrival } from "./card-surface.native";
import { useDataViewsCopy } from "./data-views-copy-context";
import { DragHandle, useDragItem } from "./data-views-drag.native";
import { CARD_ASPECT_RATIOS } from "./data-views-types.base";
import { ownWords } from "../../../platform/words-around";

/**
 * The native `BaseCard`: the web's props less `className` and `target`, which
 * mean nothing on a device (NATIVE-NOTES.md).
 */
export interface BaseCardProps extends CardSurfaceBaseProps, BaseCardOwnProps {}

type Corner = "top left" | "top right" | "bottom left";

/**
 * A corner control (checkbox, menu, grip): placed at the web's 4px inset and
 * grown with the card from its own corner, as `zoom` grows it on the web.
 */
function CornerSlot({
  corner,
  scale,
  testID,
  children,
}: {
  corner: Corner;
  scale: number;
  testID?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const inset = BASE_CARD.overlayInset * scale;
  const [vertical, horizontal] = corner.split(" ") as ["top" | "bottom", "left" | "right"];
  return (
    <Box
      position="absolute"
      {...{ [vertical]: inset, [horizontal]: inset }}
      zIndex={2}
      scale={scale === 1 ? undefined : scale}
      transformOrigin={corner}
      testID={testID}
    >
      {children}
    </Box>
  );
}

/** The top-corner overlays: the select checkbox (left) and the menu slot (right). */
function CardOverlays({
  selected,
  onToggleSelect,
  checkboxTestId,
  menu,
  menuTestId,
  scale,
}: Pick<BaseCardProps, "selected" | "onToggleSelect" | "checkboxTestId" | "menu"> & {
  menuTestId?: string;
  scale: number;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <>
      {onToggleSelect && (
        <CornerSlot corner="top left" scale={scale}>
          {/* A pressable of its own: the touch is its, never the card's (open/edit). */}
          <Checkbox
            checked={selected}
            onChange={() => onToggleSelect()}
            size="small"
            testID={checkboxTestId}
            aria-label={copy.selection.selectRow}
          />
        </CornerSlot>
      )}
      {menu != null && (
        <CornerSlot corner="top right" scale={scale} testID={menuTestId}>
          {menu}
        </CornerSlot>
      )}
    </>
  );
}

/** The title/subtitle caption, its type grown by `scale`. */
function CardCaption({ title, subtitle, topGap, scale }: { title?: React.ReactNode; subtitle?: React.ReactNode; topGap: number; scale: number }): React.JSX.Element {
  return (
    <Box mt={topGap} minWidth={0}>
      {title != null && (
        <Text variant="heading" size={BASE_CARD.titleSize * scale} lineHeight={BASE_CARD.titleLineHeight} weight="bold" truncate>
          {title}
        </Text>
      )}
      {subtitle != null && (
        <Text variant="caption" size={TEXT_SIZES.xs.fontSize * scale} lineHeight={TEXT_SIZES.xs.lineHeight} color="secondary">
          {subtitle}
        </Text>
      )}
    </Box>
  );
}

/** The stacked media / body / caption slots inside the tile (below the overlays). */
function CardContents({
  children,
  image,
  imageFallback,
  title,
  subtitle,
  overlays,
  scale,
}: Pick<BaseCardProps, "children" | "image" | "imageFallback" | "title" | "subtitle"> & {
  overlays: boolean;
  scale: number;
}): React.JSX.Element {
  const hasMedia = image != null || imageFallback != null;
  const hasBody = children != null;
  const hasCaption = title != null || subtitle != null;
  const top = contentGaps({ hasMedia, hasBody, overlays, pad: BASE_CARD.pad });
  return (
    <>
      {hasMedia && (
        <Box flex={1} minHeight={0} align="center" justify="center" overflow="hidden" radius={BASE_CARD.mediaRadius * scale}>
          {image ?? imageFallback}
        </Box>
      )}
      {hasBody && (
        <Box
          {...(hasMedia ? {} : { flex: 1 })}
          minHeight={0}
          direction="column"
          align="center"
          justify="center"
          gap={BASE_CARD.bodyGap * scale}
          mt={top.body * scale}
          overflow="hidden"
        >
          {children}
        </Box>
      )}
      {hasCaption && <CardCaption title={title} subtitle={subtitle} topGap={top.caption * scale} scale={scale} />}
    </>
  );
}

/** Everything the tile derives from its props before it can render. */
function useCardShell(props: BaseCardProps) {
  const actionable = isActionable(props.state);
  const drag = useDragItem(props.draggable === false || !actionable ? undefined : props.dragId);
  return {
    selectable: isSelectable(props),
    // The checkbox shows only where selection is offered; a stale `onToggleSelect` alone draws nothing.
    onToggleSelect: isSelectable(props) ? props.onToggleSelect ?? (() => {}) : undefined,
    slot: slotTestIds(props.testId),
    scale: props.scale ?? 1,
    actionable,
    drag,
    // A card mid-drag is a ghost of itself; the drop target is what the eye should be on.
    state: drag.dragging ? ("disabled" as const) : props.state,
    arrival: useArrival(props.emphasis),
  };
}

/** The emphasis marks: the accent bar for `attention` and `new`, the beating ring for `attention`. */
function EmphasisMarks({
  emphasis,
  color,
  scale,
  radius,
  slot,
}: {
  emphasis: NonNullable<BaseCardProps["emphasis"]>;
  color: NonNullable<BaseCardProps["color"]>;
  scale: number;
  radius: number;
  slot: (name: string) => string | undefined;
}): React.JSX.Element | null {
  if (emphasis === "none") return null;
  return (
    <>
      <AccentBar color={color} scale={scale} testID={slot("accent")} />
      {emphasis === "attention" && <AttentionRing color={color} radius={radius} testID={slot("ring")} />}
    </>
  );
}

/** The tile: its surface, its emphasis, its corner controls and its slots. */
function CardTile(props: BaseCardProps & { shell: ReturnType<typeof useCardShell> }): React.JSX.Element {
  const { shell, color = "primary", emphasis = "none", menu } = props;
  const { selectable, slot, scale, drag, state } = shell;
  const radius = CARD_SURFACE.radius * scale;
  return (
    <Box
      position="relative"
      direction="column"
      overflow="hidden"
      aspectRatio={CARD_ASPECT_RATIOS[props.aspectRatio ?? "4:3"]}
      p={BASE_CARD.pad * scale}
      radius={radius}
      {...cardSurfaceBox({ ...props, selectable, state })}
    >
      <EmphasisMarks emphasis={emphasis} color={color} scale={scale} radius={radius} slot={slot} />
      {/* Bottom-left, opposite the menu and clear of the checkbox. */}
      {drag.draggable && (
        <CornerSlot corner="bottom left" scale={scale}>
          <DragHandle handleProps={drag.handleProps} gated={drag.handleProps !== undefined} testId={slot("drag")} />
        </CornerSlot>
      )}
      <CardOverlays
        selected={props.selected ?? false}
        onToggleSelect={shell.onToggleSelect}
        checkboxTestId={slot("checkbox")}
        menu={menu}
        menuTestId={slot("menu")}
        scale={scale}
      />
      <CardContents
        image={props.image}
        imageFallback={props.imageFallback}
        title={props.title}
        subtitle={props.subtitle}
        overlays={selectable || menu != null}
        scale={scale}
      >
        {props.children}
      </CardContents>
    </Box>
  );
}

/**
 * The selectable card shell for the DataViews "Grade" (cards) layout, native:
 * the same envelope as `base-card.tsx`, on `Box`, `Checkbox`, `Text` and the
 * native drag halves. Reads no context but the copy, so it renders standalone
 * as well as inside the grid. A press calls `onClick` (the card's `role` is
 * then `button`); the checkbox and the menu take their own touches.
 */
export function BaseCard(props: BaseCardProps): React.JSX.Element {
  const shell = useCardShell(props);
  const { onClick } = props;
  const a11y = {
    "aria-label": props["aria-label"],
    "aria-disabled": shell.actionable ? undefined : true,
  };
  const tile = <CardTile {...props} shell={shell} />;
  return ownWords(
    <Animated.View style={{ opacity: shell.arrival.opacity, transform: shell.arrival.transform }}>
      {onClick ? (
        <Pressable role="button" onPress={() => onClick()} testID={props.testId} {...a11y} {...shell.drag.itemProps}>
          {tile}
        </Pressable>
      ) : (
        <Box testID={props.testId} {...a11y} {...shell.drag.itemProps}>
          {tile}
        </Box>
      )}
    </Animated.View>
  );
}

/** A tile is a block: it takes its own line in an inline form, as the web's `div` does. */
(BaseCard as InlineLevel).inlineLevel = false;
