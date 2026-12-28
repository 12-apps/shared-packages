import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { BaseCard } from "../base-card.native";
import { BaseListCard } from "../base-list-card.native";
import { CARD_SURFACE } from "../card-surface.metrics";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { DragContainerProvider } from "../data-views-drag.native";
import { DRAG_METRICS } from "../data-views-drag.metrics";

vi.mock("../../../navigation/Link/useMove.native", () => ({ useMove: () => vi.fn() }));

/**
 * FUT-9035: the card's motion never draws past the card. jsdom does no layout, so the structure that keeps it in is
 * pinned here (the ring's own clip, the row left unclipped for its drop line, the arrival's top size); the
 * `MotionInPage` native story reads the page's width while both run.
 */

function withUi(children: ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** The person's motion setting, as the device answers it. */
const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(asked);

/** react-native-web writes a Box's layout inline; jsdom's computed style drops the overflow shorthand, so the element's own is read. */
const overflowOf = (element: HTMLElement): string => element.style.overflow || element.style.overflowX;

/** The scale a `scale(n)` transform draws at. */
const scaleOf = (element: HTMLElement): number => Number(/scale\(([\d.]+)\)/.exec(element.style.transform)?.[1]);

const dropAt = (edge: "before" | "after") => ({ itemProps: () => ({}), activeId: null, dropIndicator: { id: "r", edge } });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the attention ring clips itself", () => {
  it.each([
    ["the list row", (): React.JSX.Element => <BaseListCard testId="card" title="Comanda 7" emphasis="attention" />],
    ["the tile", (): React.JSX.Element => <BaseCard testId="card" title="Comanda 7" emphasis="attention" />],
  ])("on %s, the scaled ring beats inside an absolute clip with the card's corner", async (_name, card) => {
    moveLess(false);
    render(withUi(card()));
    await act(async () => {});
    const clip = screen.getByTestId("card-ring-clip");
    expect(overflowOf(clip)).toBe("hidden");
    expect(clip).toHaveStyle({ position: "absolute", top: "0px", right: "0px", bottom: "0px", left: "0px", pointerEvents: "none" });
    expect(clip).toHaveStyle({ borderTopLeftRadius: `${CARD_SURFACE.radius}px`, borderBottomRightRadius: `${CARD_SURFACE.radius}px` });
    expect(clip).toHaveAttribute("aria-hidden", "true");
    const ring = screen.getByTestId("card-ring");
    expect(ring.parentElement).toBe(clip);
    expect(ring.style.transform).toMatch(/^scale\(/);
  });

  it("follows a divider row's square corner and a scaled row's corner", async () => {
    moveLess(false);
    const { rerender } = render(withUi(<BaseListCard testId="card" title="Comanda 7" emphasis="attention" divider />));
    await act(async () => {});
    expect(screen.getByTestId("card-ring-clip")).toHaveStyle({ borderTopLeftRadius: "0px" });
    rerender(withUi(<BaseListCard testId="card" title="Comanda 7" emphasis="attention" scale={2} />));
    expect(screen.getByTestId("card-ring-clip")).toHaveStyle({ borderTopLeftRadius: `${CARD_SURFACE.radius * 2}px` });
  });

  it("draws neither the clip nor the ring for a person who asked for less motion", async () => {
    moveLess(true);
    render(withUi(<BaseListCard testId="card" title="Comanda 7" emphasis="attention" />));
    await act(async () => {});
    expect(screen.queryAllByTestId("card-ring-clip")).toHaveLength(0);
    expect(screen.queryAllByTestId("card-ring")).toHaveLength(0);
  });
});

describe("the list row stays unclipped for its drop line", () => {
  it.each(["before", "after"] as const)("keeps visible overflow and draws the %s drop line 2 px outside it", async (edge) => {
    moveLess(false);
    render(
      withUi(
        <DragContainerProvider value={dropAt(edge)}>
          <BaseListCard testId="card" dragId="r" title="Comanda 7" emphasis="attention" />
        </DragContainerProvider>,
      ),
    );
    await act(async () => {});
    const row = screen.getByTestId("card-ring-clip").parentElement as HTMLElement;
    expect(overflowOf(row)).not.toBe("hidden");
    const line = screen.getByTestId("drop-indicator");
    expect(line.parentElement).toBe(row);
    expect(line).toHaveStyle({ position: "absolute", [edge === "before" ? "top" : "bottom"]: `-${DRAG_METRICS.markerOffset}px` });
    expect(DRAG_METRICS.markerOffset).toBe(2);
  });
});

describe("the new arrival grows to the card's size and never past it", () => {
  /** The arrival's progress: the value its one 240 ms run drives. */
  let progress: Animated.Value | undefined;
  const timing = Animated.timing;

  beforeEach(() => {
    progress = undefined;
    vi.spyOn(Animated, "timing").mockImplementation((value, config) => {
      if (config.duration === CARD_SURFACE.arrivalMs) progress = value as Animated.Value;
      return timing(value, config);
    });
  });

  it.each([
    ["the list row", (): React.JSX.Element => <BaseListCard testId="card" title="Comanda 52" emphasis="new" />],
    ["the tile", (): React.JSX.Element => <BaseCard testId="card" title="Comanda 52" emphasis="new" />],
  ])("on %s, from the start size up to 1, held at 1 past the end", async (_name, card) => {
    moveLess(false);
    render(withUi(card()));
    await act(async () => {});
    const arrival = screen.getByTestId("card").parentElement as HTMLElement;
    const at = (value: number): number => {
      act(() => progress?.setValue(value));
      return scaleOf(arrival);
    };
    expect(progress).toBeDefined();
    expect(at(0)).toBe(0.5);
    // Where the Badge's keyframe overshoots to 1.1, the card is still growing toward its own size.
    expect(at(0.5)).toBeLessThan(1);
    expect(at(0.9)).toBeLessThan(1);
    expect(at(1)).toBe(1);
    // An easing that runs past the end never grows the card past its box.
    expect(at(1.2)).toBe(1);
  });
});
