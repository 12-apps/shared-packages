import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { ClearAllControl, CloseSearchControl, useBarFrozen } from "../data-views-bar-controls.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";

/** FUT-7820: the filter bar's "Limpar" and search-close on the native renderer. */

const copy = PT_BR_DATA_VIEWS_COPY;

function Host({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

describe("ClearAllControl (native)", () => {
  it("shows the word Limpar and names the whole action", () => {
    const onClearAll = vi.fn();
    render(
      <Host>
        <ClearAllControl onClearAll={onClearAll} compact={false} testIdPrefix="pedidos" />
      </Host>,
    );
    const button = screen.getByTestId("pedidos-clear-all");
    expect(button.textContent).toContain(copy.filters.clear);
    expect(screen.getByRole("button", { name: copy.filters.clearAll })).toBe(button);
    fireEvent.click(button);
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("drops the label on the compact rung and keeps its accessible name", () => {
    const onClearAll = vi.fn();
    render(
      <Host>
        <ClearAllControl onClearAll={onClearAll} compact testIdPrefix="pedidos" />
      </Host>,
    );
    const button = screen.getByRole("button", { name: copy.filters.clearAll });
    expect(button.textContent ?? "").not.toContain(copy.filters.clear);
    fireEvent.click(button);
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});

describe("CloseSearchControl (native)", () => {
  it("is an icon button named Fechar busca that closes the takeover", () => {
    const onClose = vi.fn();
    render(
      <Host>
        <CloseSearchControl onClose={onClose} testIdPrefix="pedidos" />
      </Host>,
    );
    const button = screen.getByRole("button", { name: copy.search.close });
    expect(button).toBe(screen.getByTestId("pedidos-search-close"));
    fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("useBarFrozen (native re-export)", () => {
  it("holds the bar frozen while a menu is open and tells the report", () => {
    const report = vi.fn();
    const { result } = renderHook(() => useBarFrozen(report));
    expect(result.current.frozen).toBe(false);
    act(() => result.current.onOpenChange(true));
    expect(result.current.frozen).toBe(true);
    expect(report).toHaveBeenLastCalledWith(true);
    act(() => result.current.onOpenChange(false));
    expect(result.current.frozen).toBe(false);
  });
});

describe("inline level", () => {
  it("marks both controls as block-level", () => {
    expect((ClearAllControl as InlineLevel).inlineLevel).toBe(false);
    expect((CloseSearchControl as InlineLevel).inlineLevel).toBe(false);
  });
});
