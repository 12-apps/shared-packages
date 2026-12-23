import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import type { InlineLevel } from "../../../../platform/inline-level";
import { createUiTheme } from "../../../../tokens/theme";
import { resolveFieldEdge } from "../../../../tokens/field-edge.core";
import { QuickChip, QuickRow, quickToneColor, type QuickFilterConfig } from "../data-views-core.native";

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
    expect(screen.getByText("Atrasados")).toHaveStyle({ color: written(theme.palette.primary.main) });
    expect((QuickRow as InlineLevel).inlineLevel).toBe(false);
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
