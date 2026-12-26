/**
 * The layout ⇄ view-state mirror must not fight a saved view (FUT-9118).
 *
 * Applying a saved view writes its layout into the state a render BEFORE the
 * layout provider shows it. The mirror then saw a stored layout that differed
 * from the live one and wrote the live one back, undoing the view, and the
 * provider and the mirror took turns from there.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useLayoutStateSync } from "../data-views-grid-shell.core";
import type { DataViewsLayout } from "../data-views-types";
import type { DataViewsController } from "../use-data-views-state.core";

type Row = Record<string, unknown>;

function controller(stored: DataViewsLayout | undefined, patch: DataViewsController<Row>["patch"]) {
  return { state: { layout: stored }, patch } as unknown as DataViewsController<Row>;
}

function mount(stored: DataViewsLayout | undefined, layout: DataViewsLayout) {
  const patch = vi.fn();
  const hook = renderHook(
    ({ s, l }: { s: DataViewsLayout | undefined; l: DataViewsLayout }) => useLayoutStateSync(controller(s, patch), l),
    { initialProps: { s: stored, l: layout } },
  );
  return { patch, rerender: (s: DataViewsLayout | undefined, l: DataViewsLayout) => hook.rerender({ s, l }) };
}

describe("useLayoutStateSync", () => {
  it("leaves a saved view's layout alone while the live layout has not moved yet", () => {
    const { patch, rerender } = mount("table", "table");
    expect(patch).not.toHaveBeenCalled();

    // The saved view lands: the state says cards, the provider still shows table.
    rerender("cards", "table");
    expect(patch).not.toHaveBeenCalled();

    // The provider catches up: both agree, nothing to write.
    rerender("cards", "cards");
    expect(patch).not.toHaveBeenCalled();
  });

  it("puts the live layout into a state that has none", () => {
    const { patch, rerender } = mount(undefined, "list");
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenLastCalledWith({ layout: "list" });

    // A view saved before layouts were captured clears the stored one.
    rerender("list", "list");
    expect(patch).toHaveBeenCalledTimes(1);
    rerender(undefined, "list");
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch).toHaveBeenLastCalledWith({ layout: "list" });
  });

  it("mirrors a layout the person changes", () => {
    const { patch, rerender } = mount("table", "table");
    expect(patch).not.toHaveBeenCalled();
    rerender("table", "board");
    expect(patch).toHaveBeenCalledWith({ layout: "board" });
  });
});
