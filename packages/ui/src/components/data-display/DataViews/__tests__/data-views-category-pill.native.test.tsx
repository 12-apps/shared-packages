import { fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { PillControl } from "../data-views-core.native";
import type { FilterFieldConfig } from "../data-views-types";

/** FUT-7935: the native filter pill, as the category tree and as the flat multi-select. */

type Row = { category: string; status: string };

const category: FilterFieldConfig<Row> = {
  id: "category",
  label: "Categoria",
  control: "category",
  options: [
    { value: "drinks", label: "Bebidas" },
    { value: "water", label: "Águas", parentId: "drinks" },
    { value: "juice", label: "Sucos", parentId: "drinks" },
    { value: "food", label: "Pratos" },
  ],
};
const status: FilterFieldConfig<Row> = {
  id: "status",
  label: "Situação",
  options: [
    { value: "open", label: "Aberta" },
    { value: "closed", label: "Fechada" },
  ],
};

function withUi(children: React.ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

const at = (testId: string): HTMLElement => screen.getByTestId(testId);
const press = (testId: string): void => {
  fireEvent.click(at(testId));
};

describe("PillControl (native)", () => {
  it("opens the category tree and sends each change of the applied pick as one toggle", () => {
    const onTogglePill = vi.fn();
    render(
      withUi(
        <PillControl
          fieldId="category"
          pill={category}
          selected={["food"]}
          onTogglePill={onTogglePill}
          onClearField={vi.fn()}
          testIdPrefix="cardapio"
        />,
      ),
    );
    press("cardapio-filter-category-trigger");
    // Each hit under its parent: "Águas" is a child of "Bebidas".
    expect(at("cardapio-filter-category-option-water")).toBeInTheDocument();
    press("cardapio-filter-category-option-water");
    press("cardapio-filter-category-category-food");
    expect(onTogglePill).not.toHaveBeenCalled();
    press("cardapio-filter-category-apply");
    expect(onTogglePill.mock.calls).toEqual([
      ["category", "water", true],
      ["category", "food", false],
    ]);
  });

  it("is the flat multi-select for any other field: a toggle per tap, a clear from its ✕", () => {
    const onTogglePill = vi.fn();
    const onClearField = vi.fn();
    const { rerender } = render(
      withUi(
        <PillControl
          fieldId="status"
          pill={status}
          selected={[]}
          onTogglePill={onTogglePill}
          onClearField={onClearField}
          testIdPrefix="comandas"
        />,
      ),
    );
    press("comandas-filter-status");
    fireEvent.click(screen.getByRole("checkbox", { name: "Aberta" }));
    expect(onTogglePill).toHaveBeenLastCalledWith("status", "open", true);
    rerender(
      withUi(
        <PillControl
          fieldId="status"
          pill={status}
          selected={["open"]}
          onTogglePill={onTogglePill}
          onClearField={onClearField}
          testIdPrefix="comandas"
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Limpar Situação" }));
    expect(onClearField).toHaveBeenCalledWith("status");
  });

  it("sits in a line as the bar's pill, and is a block as the panel's stacked field", () => {
    const level = (PillControl as InlineLevel).inlineLevel as (props: Readonly<Record<string, unknown>>) => boolean;
    expect(level({})).toBe(true);
    expect(level({ layout: "pill" })).toBe(true);
    expect(level({ layout: "stacked" })).toBe(false);
  });
});
