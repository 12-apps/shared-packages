import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import type { InlineLevel } from "../../../../platform/inline-level";
import { blend, decomposeColor, getContrastRatio } from "../../../../tokens/color";
import { createUiTheme } from "../../../../tokens/theme";
import { resolveFieldEdge } from "../../../../tokens/field-edge.core";
import { Box } from "../../../layout/Box/Box.native";
import { QuickChip, QuickRail, QuickRow, quickToneColor, type QuickFilterConfig } from "../data-views-core.native";

/** FUT-7934: the native quick filter, as the bar's pill and as the "Mais" row. */

const theme = createUiTheme();
const late: QuickFilterConfig = { id: "late", label: "Atrasados", fieldId: "status", value: "late", count: 12, tone: "error" };

function withUi(children: ReactNode): React.JSX.Element {
  return <UiProvider>{children}</UiProvider>;
}

/** The colour as jsdom writes it back, so a theme string compares with an element's style. */
function written(colour: string): string {
  const probe = document.createElement("i");
  probe.style.color = colour;
  return probe.style.color;
}

describe("QuickChip (native)", () => {
  it("says whether it is pressed and toggles on press", () => {
    const onToggle = vi.fn();
    const { rerender } = render(withUi(<QuickChip quick={late} active={false} onToggle={onToggle} testIdPrefix="pedidos" />));
    const chip = screen.getByTestId("pedidos-quick-late");
    expect(chip).toHaveAttribute("role", "button");
    expect(chip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(chip);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(withUi(<QuickChip quick={late} active onToggle={onToggle} testIdPrefix="pedidos" />));
    expect(screen.getByTestId("pedidos-quick-late")).toHaveAttribute("aria-pressed", "true");
  });

  it("draws the field edge on paper at rest, the body ink with the surface on it when on", () => {
    const { rerender } = render(withUi(<QuickChip quick={late} active={false} onToggle={vi.fn()} testIdPrefix="p" />));
    const pill = (): HTMLElement => screen.getByTestId("p-quick-late").firstElementChild as HTMLElement;
    expect(pill().style.borderTopColor || pill().style.borderColor).toBe(
      written(resolveFieldEdge(theme.palette.divider, theme.palette.background.paper)),
    );
    expect(pill().style.backgroundColor).toBe(written(theme.palette.background.paper));
    expect(screen.getByText("12")).toHaveStyle({ color: written(theme.palette.danger.main) });

    rerender(withUi(<QuickChip quick={late} active onToggle={vi.fn()} testIdPrefix="p" />));
    expect(pill().style.backgroundColor).toBe(written(theme.palette.text.primary));
    expect(screen.getByText("Atrasados")).toHaveStyle({ color: written(theme.palette.background.paper) });
    expect(screen.getByText("12")).toHaveStyle({ color: written(theme.palette.background.paper) });
  });

  it("draws no count when the filter has none", () => {
    render(withUi(<QuickChip quick={{ ...late, count: undefined }} active={false} onToggle={vi.fn()} testIdPrefix="p" />));
    expect(screen.queryAllByText("12")).toHaveLength(0);
    expect((QuickChip as InlineLevel).inlineLevel).toBe(true);
  });
});

describe("QuickRow (native)", () => {
  it("is one checkbox, named by its label, toggled anywhere on the row", () => {
    const onToggle = vi.fn();
    const { rerender } = render(withUi(<QuickRow quick={late} active={false} onToggle={onToggle} testIdPrefix="p" />));
    const row = screen.getByTestId("p-more-quick-late");
    expect(row).toHaveAttribute("role", "checkbox");
    expect(row).toHaveAttribute("aria-checked", "false");
    expect(row).toHaveAttribute("aria-label", "Atrasados");
    fireEvent.click(screen.getByText("Atrasados"));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(withUi(<QuickRow quick={late} active onToggle={onToggle} testIdPrefix="p" />));
    expect(screen.getByTestId("p-more-quick-late")).toHaveAttribute("aria-checked", "true");
    // Test change: the on label is the brand's ink held on the page (FUT-9056), no longer `primary.main` itself.
    expect(screen.getByText("Atrasados")).not.toHaveStyle({ color: written(theme.palette.text.primary) });
    expect((QuickRow as InlineLevel).inlineLevel).toBe(false);
  });

  // The platform's seeds by day and by night, and a blue: the "Mais" row sits on the page, either of its grounds.
  it.each([
    ["light", undefined],
    ["dark", undefined],
    ["light", "#3B82F6"],
  ] as const)("draws the on label at 4.5:1 or more on both page grounds, %s %s (FUT-9056)", (mode, primary) => {
    const held = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<UiProvider theme={held}><QuickRow quick={late} active onToggle={vi.fn()} testIdPrefix="p" /></UiProvider>);
    const ink = getComputedStyle(screen.getByText("Atrasados")).color;
    expect(getContrastRatio(ink, held.palette.background.default)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(ink, held.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });

  // Pressed, the row lays the translucent hover wash under the label: it is read flattened over the panel's paper.
  it.each([
    ["light", undefined],
    ["dark", undefined],
    ["light", "#3B82F6"],
  ] as const)("draws the on label at 4.5:1 or more on its pressed wash, %s %s (FUT-9056)", async (mode, primary) => {
    const held = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<UiProvider theme={held}><QuickRow quick={late} active onToggle={vi.fn()} testIdPrefix="p" /></UiProvider>);
    const row = screen.getByTestId("p-more-quick-late");
    fireEvent.mouseDown(row, { button: 0, buttons: 1 });
    // The press lands after the Pressable's short press-in delay: the wash is the theme's hover, translucent.
    const face = row.firstElementChild as HTMLElement;
    await waitFor(() => expect(getComputedStyle(face).backgroundColor).toBe(held.palette.action.hover));
    const wash = getComputedStyle(face).backgroundColor;
    const ground = blend(held.palette.background.paper, wash, decomposeColor(wash).values[3] ?? 1);
    expect(getContrastRatio(getComputedStyle(screen.getByText("Atrasados")).color, ground)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("quickToneColor", () => {
  it("names the vocabulary's colour for each tone, and the muted ink for none", () => {
    expect(quickToneColor("error")).toBe("danger");
    expect(quickToneColor("warning")).toBe("warning");
    expect(quickToneColor("info")).toBe("info");
    expect(quickToneColor("success")).toBe("success");
    expect(quickToneColor(undefined)).toBe("secondary");
  });
});

/** The ground a library Box paints for `bg`, read back from the page, so a press compares with the theme's own paint. */
function boxGround(bg: "hover" | "inverse-opaque" | "inverse" | "paper"): string {
  const { unmount } = render(withUi(<Box bg={bg} testID={`ground-${bg}`} />));
  const ground = screen.getByTestId(`ground-${bg}`).style.backgroundColor;
  unmount();
  return ground;
}

/** The face a pressable draws: its first child, the Box that carries the ground. */
const face = (id: string): HTMLElement => screen.getByTestId(id).firstElementChild as HTMLElement;

describe("Quick filters under the finger (native)", () => {
  it("grounds an off chip in the theme's hover while pressed, and lets go back to paper", async () => {
    render(withUi(<QuickChip quick={late} active={false} onToggle={vi.fn()} testIdPrefix="p" />));
    const [hover, paper] = [boxGround("hover"), boxGround("paper")];
    expect(face("p-quick-late").style.backgroundColor).toBe(paper);
    fireEvent.mouseDown(screen.getByTestId("p-quick-late"));
    await waitFor(() => expect(face("p-quick-late").style.backgroundColor).toBe(hover));
    fireEvent.mouseUp(screen.getByTestId("p-quick-late"));
    await waitFor(() => expect(face("p-quick-late").style.backgroundColor).toBe(paper));
  });

  it("moves an on chip off its inverse ground while pressed", async () => {
    render(withUi(<QuickChip quick={late} active onToggle={vi.fn()} testIdPrefix="p" />));
    const [pressed, rest] = [boxGround("inverse-opaque"), boxGround("inverse")];
    expect(pressed).not.toBe(rest);
    expect(face("p-quick-late").style.backgroundColor).toBe(rest);
    fireEvent.mouseDown(screen.getByTestId("p-quick-late"));
    await waitFor(() => expect(face("p-quick-late").style.backgroundColor).toBe(pressed));
  });

  it("grounds the \"Mais\" row in the theme's hover while pressed", async () => {
    render(withUi(<QuickRow quick={late} active={false} onToggle={vi.fn()} testIdPrefix="p" />));
    const hover = boxGround("hover");
    expect(face("p-more-quick-late").style.backgroundColor).not.toBe(hover);
    fireEvent.mouseDown(screen.getByTestId("p-more-quick-late"));
    await waitFor(() => expect(face("p-more-quick-late").style.backgroundColor).toBe(hover));
  });
});

describe("QuickRail (native)", () => {
  it("keeps the chips on one line that scrolls sideways, never wrapping", () => {
    const paid: QuickFilterConfig = { id: "paid", label: "Pagos", fieldId: "status", value: "paid", count: 214 };
    render(
      withUi(
        <QuickRail testId="rail">
          <QuickChip quick={late} active onToggle={vi.fn()} testIdPrefix="p" />
          <QuickChip quick={paid} active={false} onToggle={vi.fn()} testIdPrefix="p" />
        </QuickRail>,
      ),
    );
    const rail = screen.getByTestId("rail");
    // react-native-web draws a horizontal ScrollView as a box that scrolls on x.
    expect(getComputedStyle(rail).overflowX).toBe("auto");
    const row = screen.getByTestId("p-quick-late").parentElement as HTMLElement;
    expect(row.contains(screen.getByTestId("p-quick-paid"))).toBe(true);
    expect(row.style.flexDirection).toBe("row");
    expect(row.style.flexWrap).not.toBe("wrap");
    expect((QuickRail as InlineLevel).inlineLevel).toBe(false);
  });
});
