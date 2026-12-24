import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { inkOn, worstRatio } from "../../../../tokens/hold-contrast";
import { createUiTheme } from "../../../../tokens/theme";
import { lineOf } from "../../../form/Form/Form.inline.native";
import { Box } from "../../../layout/Box/Box.native";
import { Text } from "../../../typography/Text/Text.native";
import { BaseCard } from "../base-card.native";
import { CARD_SURFACE } from "../card-surface.metrics";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { DragContainerProvider } from "../data-views-drag.native";

/** FUT-7932: the native Grade tile, on the native Box, Checkbox and Text. */

function withUi(children: ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <WithCopy>{children}</WithCopy>
    </UiProvider>
  );
}

function WithCopy({ children }: { children: ReactNode }): React.JSX.Element {
  return <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>;
}

/** The person's motion setting, as the device answers it. */
const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(asked);

/** The tile's own surface: the box inside the press target. */
const surfaceOf = (testId: string): HTMLElement => screen.getByTestId(testId).firstElementChild as HTMLElement;

describe("BaseCard (native)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the title, subtitle and body, and a press calls onClick", () => {
    const onClick = vi.fn();
    render(withUi(<BaseCard testId="card" title="Pão" subtitle="R$ 5,00" onClick={onClick}><span>corpo</span></BaseCard>));
    expect(screen.getByText("Pão")).toBeInTheDocument();
    expect(screen.getByText("R$ 5,00")).toBeInTheDocument();
    expect(screen.getByText("corpo")).toBeInTheDocument();
    expect(screen.getByTestId("card")).toHaveAttribute("role", "button");
    fireEvent.click(screen.getByTestId("card"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("draws selection with the colour prop: a 2px ring in the palette colour, never a style colour", () => {
    render(withUi(<BaseCard testId="card" selectable selected onToggleSelect={() => {}} onClick={() => {}} />));
    const surface = surfaceOf("card");
    expect(surface).toHaveStyle({ borderTopWidth: "2px", borderTopStyle: "solid" });
    expect(screen.getByTestId("card-checkbox")).toBeInTheDocument();
  });

  it.each(["light", "dark"] as const)("on a Box a role fills, what a selected tile holds reads on its wash over that fill, %s (FUT-8028)", (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <WithCopy>
          <Box bg="primary" testID="fill">
            <BaseCard testId="card" selectable selected onToggleSelect={() => {}}><Text color="danger" testID="word">a</Text></BaseCard>
          </Box>
        </WithCopy>
      </UiProvider>,
    );
    const paint = (testId: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(testId));
    const under = inkOn(theme.palette.action.selected, paint("fill").backgroundColor);
    const reads = (ink: string): number => worstRatio(ink, [under], theme.contrast.text);
    expect(reads(paint("word").color)).toBeGreaterThanOrEqual(Math.min(theme.contrast.text, Math.max(reads("#ffffff"), reads("#000000"))) - 0.02);
  });

  it("drops a stale selection when the card is not selectable, and shows no checkbox", () => {
    render(withUi(<BaseCard testId="card" selected onClick={() => {}} />));
    expect(surfaceOf("card")).toHaveStyle({ borderTopWidth: "1px" });
    expect(screen.queryAllByTestId("card-checkbox")).toHaveLength(0);
  });

  it("toggles selection from the checkbox without pressing the card", () => {
    const onClick = vi.fn();
    const onToggleSelect = vi.fn();
    render(withUi(<BaseCard testId="card" selectable onToggleSelect={onToggleSelect} onClick={onClick} />));
    const box = screen.getByLabelText(PT_BR_DATA_VIEWS_COPY.selection.selectRow);
    fireEvent.click(box);
    expect(onToggleSelect).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("tells a cancelled record from an inert one", () => {
    const { rerender } = render(withUi(<BaseCard testId="card" state="cancelled" onClick={() => {}} />));
    expect(surfaceOf("card")).toHaveStyle({ opacity: "0.65" });
    rerender(withUi(<BaseCard testId="card" state="disabled" onClick={() => {}} />));
    expect(surfaceOf("card")).toHaveStyle({ opacity: "0.45" });
  });

  it("announces a card with no action in its state as disabled, as the web's aria-disabled does", () => {
    // Without onClick: react-native-web's Pressable writes aria-disabled from its own
    // `disabled`, so only the plain box carries it under test (NATIVE-NOTES.md).
    render(withUi(<BaseCard testId="card" state="cancelled" />));
    expect(screen.getByTestId("card")).toHaveAttribute("aria-disabled", "true");
  });

  it("puts the menu in its own corner slot", () => {
    render(withUi(<BaseCard testId="card" menu={<span>menu</span>} />));
    expect(screen.getByTestId("card-menu")).toHaveTextContent("menu");
  });

  it("draws the grip only inside a drag container, and vetoes it on an inert card", () => {
    const value = { itemProps: (id: string | number) => ({ "data-id": String(id) }), activeId: null, dropIndicator: null };
    const { rerender } = render(withUi(<BaseCard testId="card" dragId="a" />));
    expect(screen.queryAllByTestId("card-drag")).toHaveLength(0);
    rerender(withUi(<DragContainerProvider value={value}><BaseCard testId="card" dragId="a" /></DragContainerProvider>));
    expect(screen.getByTestId("card-drag")).toBeInTheDocument();
    rerender(withUi(<DragContainerProvider value={value}><BaseCard testId="card" dragId="a" state="disabled" /></DragContainerProvider>));
    expect(screen.queryAllByTestId("card-drag")).toHaveLength(0);
  });

  it("grows padding and type with scale, as zoom does on the web", () => {
    const { rerender } = render(withUi(<BaseCard testId="card" title="Pão" />));
    const one = parseFloat(surfaceOf("card").style.paddingTop);
    const titleOne = parseFloat(screen.getByText("Pão").style.fontSize);
    expect(titleOne).toBeCloseTo(15.2);
    rerender(withUi(<BaseCard testId="card" title="Pão" scale={2} />));
    expect(parseFloat(surfaceOf("card").style.paddingTop)).toBeCloseTo(one * 2);
    expect(parseFloat(screen.getByText("Pão").style.fontSize)).toBeCloseTo(titleOne * 2);
  });

  it("draws the accent bar for attention and new, and nothing for none", () => {
    const { rerender } = render(withUi(<BaseCard testId="card" emphasis="new" />));
    expect(screen.getByTestId("card-accent")).toBeInTheDocument();
    rerender(withUi(<BaseCard testId="card" />));
    expect(screen.queryAllByTestId("card-accent")).toHaveLength(0);
  });

  it("takes its own line in an inline form", () => {
    expect(lineOf(<BaseCard />)).toBe("line");
  });
  it("beats the attention ring for attention, and draws no ring for new", async () => {
    moveLess(false);
    const { rerender } = render(withUi(<BaseCard testId="card" emphasis="attention" />));
    await act(async () => {});
    expect(screen.getByTestId("card-ring")).toBeInTheDocument();
    rerender(withUi(<BaseCard testId="card" emphasis="new" />));
    expect(screen.queryAllByTestId("card-ring")).toHaveLength(0);
  });

  it("draws no ring for a person who asked for less motion", async () => {
    moveLess(true);
    render(withUi(<BaseCard testId="card" emphasis="attention" />));
    await act(async () => {});
    expect(screen.queryAllByTestId("card-ring")).toHaveLength(0);
  });

  describe("the new arrival", () => {
    /** The durations of the runs that were started: `useEntrance` builds its run first and starts it only once motion is allowed. */
    const started: number[] = [];
    const timing = Animated.timing;

    beforeEach(() => {
      started.length = 0;
      vi.spyOn(Animated, "timing").mockImplementation((value, config) => {
        const run = timing(value, config);
        const start = run.start.bind(run);
        run.start = (callback) => {
          started.push(config.duration ?? 0);
          start(callback);
        };
        return run;
      });
    });

    const arrivals = (): number => started.filter((duration) => duration === CARD_SURFACE.arrivalMs).length;

    it("runs once at the arrival's duration for a new card", async () => {
      moveLess(false);
      render(withUi(<BaseCard testId="card" emphasis="new" />));
      await act(async () => {});
      expect(arrivals()).toBe(1);
    });

    it("does not run for a person who asked for less motion, and the card is at rest", async () => {
      moveLess(true);
      render(withUi(<BaseCard testId="card" emphasis="new" />));
      await act(async () => {});
      expect(arrivals()).toBe(0);
      const arrival = screen.getByTestId("card").parentElement as HTMLElement;
      expect(arrival.style.opacity).toBe("1");
      expect(arrival.style.transform).toBe("scale(1)");
    });

    it.each([["attention", "attention" as const], ["no emphasis", undefined]])("does not run for %s", async (_name, emphasis) => {
      moveLess(false);
      render(withUi(<BaseCard testId="card" emphasis={emphasis} />));
      await act(async () => {});
      expect(arrivals()).toBe(0);
    });
  });

  it("gives the card its aria-label", () => {
    render(withUi(<BaseCard testId="card" title="Pão" aria-label="Pão, R$ 5,00" onClick={() => undefined} />));
    expect(screen.getByTestId("card")).toHaveAttribute("aria-label", "Pão, R$ 5,00");
  });
});
