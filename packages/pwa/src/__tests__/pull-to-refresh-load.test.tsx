/** The web's gesture is loaded when it is needed: a load that fails has to reach the host. */
import type { PullRefreshProps } from "@12-apps/ui/utility/PullRefresh";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import { PT_BR_PULL_TO_REFRESH_MESSAGES } from "../pt-BR";
import { PullToRefresh } from "../react/pull-to-refresh";

const failure = vi.hoisted((): { current: unknown } => ({ current: null }));

vi.mock("@12-apps/ui/utility/PullRefresh", () => ({
  PullRefresh: ({ children, enabled, onLoadError }: PullRefreshProps) => {
    useEffect(() => {
      if (enabled) onLoadError?.(failure.current);
    }, [enabled]);
    return children;
  },
}));

describe("a gesture that cannot be loaded", () => {
  it.each([
    ["an error", new Error("Failed to fetch dynamically imported module")],
    ["anything else", "Failed to fetch dynamically imported module"],
  ])("is reported with its reason (%s), and the page stays", (_kind, thrown) => {
    failure.current = thrown;
    const onDiagnostic = vi.fn();
    render(
      <PullToRefresh messages={PT_BR_PULL_TO_REFRESH_MESSAGES} platform={() => true} onDiagnostic={onDiagnostic}>
        <p>menu</p>
      </PullToRefresh>,
    );
    expect(onDiagnostic.mock.calls).toEqual([
      ["pwa: pull-to-refresh mounted", { enabled: true, supported: true }],
      ["pwa: pull-to-refresh not loaded", { reason: "Failed to fetch dynamically imported module" }],
    ]);
    expect(screen.queryAllByText("menu")).toHaveLength(1);
  });
});
