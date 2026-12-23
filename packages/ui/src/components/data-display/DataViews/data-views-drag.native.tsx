import type * as React from "react";
import type { ReactNode } from "react";

import { Box } from "../../layout/Box/index.native";
import { seenThrough, type InlineLevel } from "../../../platform/inline-level";
import { webData } from "../../../platform/web-data";
import { useUiTheme } from "../../../provider/use-ui-theme.native";

import {
  DragContainerProvider as CoreDragContainerProvider,
  type DragContainerValue,
  type DragItemProps,
} from "./data-views-drag.core";
import { DRAG_METRICS } from "./data-views-drag.metrics";

export { useDragItem, type DragContainerValue, type DragItemProps } from "./data-views-drag.core";

/**
 * The native provider: the core's, defined here so its static is set on a
 * binding this module owns (a write to an imported one is an import-time side
 * effect a bundler may drop).
 */
export function DragContainerProvider(props: {
  value: DragContainerValue;
  children: ReactNode;
}): React.JSX.Element {
  return <CoreDragContainerProvider {...props} />;
}

/** The provider draws nothing: a host sees through it to what it holds. */
(DragContainerProvider as InlineLevel).inlineLevel = seenThrough;

/** The body ink at the disabled step, the grip's dots (the web's `text.disabled`). */
const DOT_INK = { color: "text", alpha: 0.38 } as const;

/**
 * THE DROP MARKER, native: the same rule across the card's edge as the web's,
 * drawn over the gap (absolute, so nothing reflows), out of the touch path and
 * hidden from assistive tech (the list announces the position, not each row).
 */
export function DropIndicator({ edge }: { edge: "before" | "after" }): React.JSX.Element {
  const offset = -DRAG_METRICS.markerOffset;
  return (
    <Box
      aria-hidden
      pointerEvents="none"
      position="absolute"
      left={0}
      right={0}
      {...(edge === "before" ? { top: offset } : { bottom: offset })}
      height={DRAG_METRICS.markerThickness}
      radius="full"
      bg="primary"
      zIndex={DRAG_METRICS.markerLayer}
      testID="drop-indicator"
      {...webData({ slot: "drop-indicator", dropEdge: edge })}
    />
  );
}
(DropIndicator as InlineLevel).inlineLevel = true;

/**
 * The grip, native: six dots in two columns. A handle with no `handleProps`
 * is only an affordance, so it is hidden from assistive tech. `gated` changes
 * the web's cursor only: a touch screen has none (NATIVE-NOTES.md).
 */
export function DragHandle({
  handleProps,
  gated: _gated,
  testId,
}: {
  handleProps: DragItemProps | undefined;
  gated: boolean;
  testId?: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const gap = DRAG_METRICS.dotGap / theme.spacing(1);
  return (
    <Box
      aria-hidden={handleProps ? undefined : true}
      testID={testId}
      {...handleProps}
      direction="row"
      wrap
      gap={gap}
      width={DRAG_METRICS.dot * 2 + DRAG_METRICS.dotGap + theme.spacing(0.5) * 2}
      shrink={0}
      p={0.5}
      radius="md"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <Box key={index} width={DRAG_METRICS.dot} height={DRAG_METRICS.dot} radius="full" tint={DOT_INK} />
      ))}
    </Box>
  );
}
(DragHandle as InlineLevel).inlineLevel = true;
