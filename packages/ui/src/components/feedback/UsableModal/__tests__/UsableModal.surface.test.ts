/**
 * `useOpenedSurface` on its own: a modal reopened as the exit timer fires must
 * still get a surface, whichever order the timer and the reopening land in.
 */
import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SURFACE_EXIT_MS, useOpenedSurface } from "../UsableModal.surface";

describe("useOpenedSurface", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets go of the surface once closed and its exit window has run", () => {
    const { result, rerender } = renderHook(({ open }) => useOpenedSurface(open, "sheet"), {
      initialProps: { open: true },
    });
    rerender({ open: false });
    expect(result.current).toBe("sheet");
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS);
    });
    expect(result.current).toBeNull();
  });

  it("draws a modal reopened just before the exit timer fires", () => {
    const { result, rerender } = renderHook(({ open }) => useOpenedSurface(open, "sheet"), {
      initialProps: { open: true },
    });
    rerender({ open: false });
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS - 1);
    });
    rerender({ open: true });
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS * 2);
    });
    expect(result.current).toBe("sheet");
  });

  it("draws a modal whose exit timer fires after the reopening render and before its cleanup", () => {
    const { result, rerender } = renderHook(
      ({ open, fire }: { open: boolean; fire: boolean }) => {
        const surface = useOpenedSurface(open, "sheet");
        // A layout effect runs after the reopening render commits and before
        // the passive cleanup that would clear the timer.
        useLayoutEffect(() => {
          if (fire) vi.advanceTimersByTime(SURFACE_EXIT_MS);
        }, [fire]);
        return surface;
      },
      { initialProps: { open: true, fire: false } },
    );
    rerender({ open: false, fire: false });
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS - 1);
    });
    rerender({ open: true, fire: true });
    expect(result.current).toBe("sheet");
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS * 2);
    });
    expect(result.current).toBe("sheet");
  });
});
