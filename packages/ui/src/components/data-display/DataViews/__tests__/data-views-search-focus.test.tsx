/**
 * FUT-9118: a focused keyword box counts as open (`SearchOpenState`), so the
 * focus it reports must end even when the field goes without a blur. Drawn as
 * the magnifier, or unmounted, while focused, a field never fires one, and the
 * bar would have kept an absent box open and priced it as one.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useFocusReport } from "../data-views-search-open";

describe("useFocusReport", () => {
  it("reports the focus lost when the field is drawn as the magnifier", () => {
    const report = vi.fn();
    const { result, rerender } = renderHook(({ drawn }) => useFocusReport(report, drawn), {
      initialProps: { drawn: true },
    });
    act(() => result.current.onFocus());
    expect(report).toHaveBeenLastCalledWith(true);

    rerender({ drawn: false });

    expect(report).toHaveBeenLastCalledWith(false);
  });

  it("reports the focus lost when the field unmounts while focused", () => {
    const report = vi.fn();
    const { result, unmount } = renderHook(() => useFocusReport(report, true));
    act(() => result.current.onFocus());

    unmount();

    expect(report).toHaveBeenLastCalledWith(false);
  });

  it("reports nothing for a field that never held the focus", () => {
    const report = vi.fn();
    const { rerender, unmount } = renderHook(({ drawn }) => useFocusReport(report, drawn), {
      initialProps: { drawn: true },
    });
    rerender({ drawn: false });
    unmount();

    expect(report).not.toHaveBeenCalled();
  });
});
