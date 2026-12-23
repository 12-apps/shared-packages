import { render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { seenThrough, type InlineLevel } from "../../../../platform/inline-level";
import { DragContainerProvider, DragHandle, DropIndicator, useDragItem } from "../data-views-core.native";

/** FUT-7929: the drag halves a native card draws, built from the native Box. */

function withUi(children: ReactNode): React.JSX.Element {
  return <UiProvider>{children}</UiProvider>;
}

describe("DataViews drag (native)", () => {
  it("draws the drop marker over the gap at the given edge, out of the touch path", () => {
    render(withUi(<DropIndicator edge="before" />));
    const before = screen.getByTestId("drop-indicator");
    expect(before).toHaveStyle({ position: "absolute", top: "-2px", height: "3px", zIndex: "2" });
    expect(before).toHaveAttribute("aria-hidden", "true");
    expect(before).toHaveStyle({ pointerEvents: "none" });
  });

  it("puts the marker under the card for `after`", () => {
    render(withUi(<DropIndicator edge="after" />));
    expect(screen.getByTestId("drop-indicator")).toHaveStyle({ bottom: "-2px" });
  });

  it("draws six dots, hidden from assistive tech until it carries handle props", () => {
    const { rerender } = render(withUi(<DragHandle handleProps={undefined} gated={false} testId="grip" />));
    const grip = screen.getByTestId("grip");
    expect(grip.children).toHaveLength(6);
    expect(grip).toHaveAttribute("aria-hidden", "true");

    rerender(withUi(<DragHandle handleProps={{ "aria-label": "Arrastar" }} gated testId="grip" />));
    expect(screen.getByTestId("grip")).not.toHaveAttribute("aria-hidden");
    expect(screen.getByTestId("grip")).toHaveAttribute("aria-label", "Arrastar");
  });

  it("hands an item its props and drop edge through the provider, nothing without one", () => {
    const outside = renderHook(() => useDragItem("a"));
    expect(outside.result.current).toEqual({ draggable: false, itemProps: {}, handleProps: undefined, dragging: false, dropEdge: null });

    const value = {
      itemProps: (id: string | number) => ({ "data-id": String(id) }),
      activeId: "a",
      dropIndicator: { id: "a", edge: "after" as const },
    };
    const inside = renderHook(() => useDragItem("a"), {
      wrapper: ({ children }) => <DragContainerProvider value={value}>{children}</DragContainerProvider>,
    });
    expect(inside.result.current).toMatchObject({ draggable: true, itemProps: { "data-id": "a" }, dragging: true, dropEdge: "after" });
  });

  it("declares how a host lays each piece inline", () => {
    expect((DropIndicator as InlineLevel).inlineLevel).toBe(true);
    expect((DragHandle as InlineLevel).inlineLevel).toBe(true);
    expect((DragContainerProvider as InlineLevel).inlineLevel).toBe(seenThrough);
  });
});
