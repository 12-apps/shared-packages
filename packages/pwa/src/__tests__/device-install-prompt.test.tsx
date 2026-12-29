import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useInstallPrompt } from "../install-prompt.native";

describe("useInstallPrompt on a device", () => {
  it("offers nothing: the app is already installed", async () => {
    const { result } = renderHook(() => useInstallPrompt({ enabled: true }));
    expect(result.current.offer).toBe("none");
    await expect(result.current.install()).resolves.toBeUndefined();
    act(() => result.current.dismiss());
    expect(result.current.offer).toBe("none");
  });

  it("says why once per mount, as an installed app does in a browser", () => {
    const onDiagnostic = vi.fn();
    const { rerender } = renderHook(
      ({ report }) => useInstallPrompt({ enabled: true, onDiagnostic: report }),
      { initialProps: { report: onDiagnostic } },
    );
    rerender({ report: vi.fn(onDiagnostic) });
    expect(onDiagnostic).toHaveBeenCalledExactlyOnceWith("install-invite: nothing to offer", {
      installed: true,
      dismissed: false,
      hasDeferred: false,
      earlyScriptPresent: false,
      earlyEventHeld: false,
      earlyEventFiredAt: null,
      iosInstallable: false,
      standalone: true,
    });
  });

  it("says nothing while the host's gate is off", () => {
    const onDiagnostic = vi.fn();
    renderHook(() => useInstallPrompt({ enabled: false, onDiagnostic }));
    expect(onDiagnostic).not.toHaveBeenCalled();
  });
});
